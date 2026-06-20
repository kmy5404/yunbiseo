import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

// .env.local 로드 (mcp/ 상위 디렉터리 = 프로젝트 루트)
const __dirname = dirname(fileURLToPath(import.meta.url));
// dist/index.js 기준으로는 ../../.env.local, ts 직접 실행 시는 ../.env.local
const envPath = resolve(__dirname, "../../.env.local");
const envPathFallback = resolve(__dirname, "../.env.local");
config({ path: envPath });
if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
  config({ path: envPathFallback });
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  process.stderr.write(
    "❌ .env.local 에서 NEXT_PUBLIC_SUPABASE_URL 또는 SUPABASE_SERVICE_ROLE_KEY 를 찾을 수 없습니다.\n"
  );
  process.exit(1);
}

function createAdminClient(): SupabaseClient {
  return createClient(SUPABASE_URL!, SUPABASE_SERVICE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

// ─── Tool 정의 ───────────────────────────────────────────────────────────────

const TOOLS = [
  // 직원
  {
    name: "list_employees",
    description: "직원 목록을 조회합니다. 담당자 할당이나 직원 확인 시 사용합니다.",
    inputSchema: {
      type: "object",
      properties: {
        is_active: { type: "boolean", description: "재직 여부 (기본값: true)" },
      },
    },
  },

  // 고객
  {
    name: "list_customers",
    description: "고객/거래처 목록을 조회합니다. 이름으로 검색할 수 있습니다.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "고객명 또는 담당자명으로 검색" },
        limit: { type: "number", description: "최대 조회 수 (기본 20)" },
      },
    },
  },
  {
    name: "create_customer",
    description: "새 고객/거래처를 등록합니다.",
    inputSchema: {
      type: "object",
      required: ["name"],
      properties: {
        name: { type: "string", description: "고객(회사)명 *필수*" },
        customer_type: {
          type: "string",
          enum: ["개인", "개인사업자", "법인"],
          description: "고객 유형 (기본: 법인)",
        },
        contact_name: { type: "string", description: "담당자 이름" },
        contact_email: { type: "string", description: "담당자 이메일" },
        contact_phone: { type: "string", description: "담당자 전화번호" },
        representative_name: { type: "string", description: "대표자명" },
        business_number: { type: "string", description: "사업자등록번호" },
        address: { type: "string", description: "주소" },
        memo: { type: "string", description: "메모" },
      },
    },
  },
  {
    name: "update_customer",
    description: "기존 고객 정보를 수정합니다.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string", description: "고객 ID *필수*" },
        name: { type: "string" },
        customer_type: { type: "string", enum: ["개인", "개인사업자", "법인"] },
        contact_name: { type: "string" },
        contact_email: { type: "string" },
        contact_phone: { type: "string" },
        representative_name: { type: "string" },
        business_number: { type: "string" },
        address: { type: "string" },
        memo: { type: "string" },
      },
    },
  },

  // 프로젝트
  {
    name: "list_projects",
    description: "프로젝트 목록을 조회합니다.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", description: "상태 필터 (예: 진행중, 완료, 보류)" },
        customer_name: { type: "string", description: "고객명으로 필터" },
        query: { type: "string", description: "프로젝트명 검색" },
        limit: { type: "number", description: "최대 조회 수 (기본 20)" },
      },
    },
  },
  {
    name: "create_project",
    description: "새 프로젝트를 등록합니다.",
    inputSchema: {
      type: "object",
      required: ["name"],
      properties: {
        name: { type: "string", description: "프로젝트명 *필수*" },
        customer_name: { type: "string", description: "고객명 (자동으로 ID 조회)" },
        customer_id: { type: "string", description: "고객 ID" },
        status: { type: "string", description: "상태 (기본: 진행중)" },
        start_date: { type: "string", description: "시작일 (YYYY-MM-DD)" },
        end_date: { type: "string", description: "종료일 (YYYY-MM-DD)" },
        description: { type: "string", description: "설명" },
        manager: { type: "string", description: "담당PM" },
      },
    },
  },
  {
    name: "update_project",
    description: "기존 프로젝트를 수정합니다.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string", description: "프로젝트 ID *필수*" },
        name: { type: "string" },
        status: { type: "string" },
        start_date: { type: "string" },
        end_date: { type: "string" },
        description: { type: "string" },
        manager: { type: "string" },
      },
    },
  },

  // 할일
  {
    name: "list_tasks",
    description: "할일(태스크) 목록을 조회합니다.",
    inputSchema: {
      type: "object",
      properties: {
        status: {
          type: "string",
          description: "상태 필터: 백로그, 할 일, 진행중, 완료, 취소",
        },
        project_id: { type: "string", description: "프로젝트 ID로 필터" },
        query: { type: "string", description: "제목 검색" },
        limit: { type: "number", description: "최대 조회 수 (기본 30)" },
      },
    },
  },
  {
    name: "create_task",
    description: "새 할일(태스크)을 등록합니다.",
    inputSchema: {
      type: "object",
      required: ["title"],
      properties: {
        title: { type: "string", description: "할일 제목 *필수*" },
        description: { type: "string", description: "상세 설명" },
        status: {
          type: "string",
          enum: ["백로그", "할 일", "진행중", "완료", "취소"],
          description: "상태 (기본: 할 일)",
        },
        priority: {
          type: "string",
          enum: ["높음", "보통", "낮음"],
          description: "우선순위 (기본: 보통)",
        },
        due_date: { type: "string", description: "마감일 (YYYY-MM-DD)" },
        project_id: { type: "string", description: "연결할 프로젝트 ID" },
        project_name: { type: "string", description: "연결할 프로젝트명 (자동 조회)" },
        assignee_name: { type: "string", description: "담당자 이름 (직원명으로 자동 조회)" },
      },
    },
  },
  {
    name: "update_task",
    description: "할일 상태 변경 또는 내용을 수정합니다.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string", description: "할일 ID *필수*" },
        title: { type: "string" },
        description: { type: "string" },
        status: {
          type: "string",
          enum: ["백로그", "할 일", "진행중", "완료", "취소"],
        },
        priority: { type: "string", enum: ["높음", "보통", "낮음"] },
        due_date: { type: "string" },
      },
    },
  },

  // 일정
  {
    name: "list_schedules",
    description: "일정 목록을 조회합니다.",
    inputSchema: {
      type: "object",
      properties: {
        start_date: { type: "string", description: "조회 시작일 (YYYY-MM-DD), 기본: 오늘" },
        end_date: { type: "string", description: "조회 종료일 (YYYY-MM-DD)" },
        category: { type: "string", description: "카테고리 필터" },
        limit: { type: "number", description: "최대 조회 수 (기본 20)" },
      },
    },
  },
  {
    name: "create_schedule",
    description: "새 일정을 등록합니다.",
    inputSchema: {
      type: "object",
      required: ["title", "start_at"],
      properties: {
        title: { type: "string", description: "일정 제목 *필수*" },
        start_at: {
          type: "string",
          description: "시작 시각 *필수* (YYYY-MM-DD HH:mm 또는 ISO8601)",
        },
        end_at: {
          type: "string",
          description: "종료 시각 (미입력 시 시작+1시간, 종일 일정이면 시작일 끝)",
        },
        all_day: { type: "boolean", description: "종일 일정 여부 (기본: false)" },
        category: {
          type: "string",
          description: "카테고리 (예: meeting, personal, work, other)",
        },
        description: { type: "string", description: "설명" },
        location: { type: "string", description: "장소" },
        project_id: { type: "string", description: "연결 프로젝트 ID" },
        customer_id: { type: "string", description: "연결 고객 ID" },
        attendee_names: {
          type: "array",
          items: { type: "string" },
          description: "참석자 이름 목록 (직원명, 자동 조회)",
        },
      },
    },
  },

  // 매출
  {
    name: "list_revenues",
    description: "매출 목록을 조회합니다.",
    inputSchema: {
      type: "object",
      properties: {
        is_paid: { type: "boolean", description: "입금 여부 필터" },
        project_id: { type: "string", description: "프로젝트 ID 필터" },
        limit: { type: "number", description: "최대 조회 수 (기본 20)" },
      },
    },
  },
  {
    name: "create_revenue",
    description: "매출을 등록합니다.",
    inputSchema: {
      type: "object",
      required: ["title", "total_amount", "revenue_date"],
      properties: {
        title: { type: "string", description: "매출 항목명 *필수*" },
        total_amount: { type: "number", description: "총액 *필수*" },
        revenue_date: { type: "string", description: "매출일 (YYYY-MM-DD) *필수*" },
        project_id: { type: "string", description: "연결 프로젝트 ID" },
        project_name: { type: "string", description: "연결 프로젝트명 (자동 조회)" },
        vat_included: { type: "boolean", description: "부가세 포함 여부 (기본: true)" },
        is_paid: { type: "boolean", description: "입금 여부 (기본: false)" },
        expected_payment_date: { type: "string", description: "입금 예정일 (YYYY-MM-DD)" },
        memo: { type: "string", description: "메모" },
      },
    },
  },

  // 미팅
  {
    name: "list_meetings",
    description: "미팅 기록 목록을 조회합니다.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: { type: "string", description: "프로젝트 ID 필터" },
        customer_id: { type: "string", description: "고객 ID 필터" },
        limit: { type: "number", description: "최대 조회 수 (기본 20)" },
      },
    },
  },
  {
    name: "create_meeting",
    description: "미팅 기록을 등록합니다. 전사록 또는 요약 중 하나는 필요합니다.",
    inputSchema: {
      type: "object",
      required: ["transcript"],
      properties: {
        transcript: { type: "string", description: "미팅 전사록/내용 *필수*" },
        title: { type: "string", description: "미팅 제목 (미입력 시 자동 생성)" },
        summary: { type: "string", description: "요약" },
        project_name: { type: "string", description: "연결 프로젝트명" },
        project_id: { type: "string", description: "연결 프로젝트 ID" },
        customer_name: { type: "string", description: "연결 고객명" },
        customer_id: { type: "string", description: "연결 고객 ID" },
        started_at: { type: "string", description: "시작 시각" },
        ended_at: { type: "string", description: "종료 시각" },
      },
    },
  },

  // 메모/노트
  {
    name: "create_note",
    description: "프로젝트 또는 고객에 메모를 추가합니다.",
    inputSchema: {
      type: "object",
      required: ["content"],
      properties: {
        content: { type: "string", description: "메모 내용 *필수*" },
        title: { type: "string", description: "제목 (없으면 내용 첫 줄 사용)" },
        project_id: { type: "string", description: "연결 프로젝트 ID" },
        project_name: { type: "string", description: "연결 프로젝트명 (자동 조회)" },
        customer_id: { type: "string", description: "연결 고객 ID" },
        customer_name: { type: "string", description: "연결 고객명 (자동 조회)" },
      },
    },
  },
];

// ─── Helper 함수 ─────────────────────────────────────────────────────────────

function parseDateTime(value: string): string {
  // "YYYY-MM-DD HH:mm" 형식 처리
  const simple = value.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})$/);
  if (simple) return `${simple[1]}T${simple[2]}:00+09:00`;

  // 이미 ISO 형식이면 그대로
  if (/T/.test(value)) return value;

  // 날짜만 있으면 시작은 09:00 KST
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T09:00:00+09:00`;

  return value;
}

function addHours(isoString: string, hours: number): string {
  return new Date(new Date(isoString).getTime() + hours * 3600000).toISOString();
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function resolveProjectId(
  sb: SupabaseClient,
  id?: string,
  name?: string
): Promise<string | null> {
  if (id) return id;
  if (!name) return null;
  const { data } = await sb
    .from("projects")
    .select("id")
    .ilike("name", `%${name}%`)
    .limit(1)
    .maybeSingle();
  if (!data) throw new Error(`프로젝트 "${name}"을(를) 찾을 수 없습니다.`);
  return data.id as string;
}

async function resolveCustomerId(
  sb: SupabaseClient,
  id?: string,
  name?: string
): Promise<string | null> {
  if (id) return id;
  if (!name) return null;
  const { data } = await sb
    .from("customers")
    .select("id")
    .ilike("name", `%${name}%`)
    .limit(1)
    .maybeSingle();
  if (!data) throw new Error(`고객 "${name}"을(를) 찾을 수 없습니다.`);
  return data.id as string;
}

async function resolveEmployeeIds(
  sb: SupabaseClient,
  names: string[]
): Promise<string[]> {
  const ids: string[] = [];
  for (const n of names) {
    const { data } = await sb
      .from("employees")
      .select("id")
      .ilike("name", `%${n}%`)
      .limit(1)
      .maybeSingle();
    if (data) ids.push(data.id as string);
  }
  return ids;
}

function ok(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

function err(text: string) {
  return { content: [{ type: "text" as const, text: `❌ ${text}` }], isError: true };
}

// ─── Tool 핸들러 ──────────────────────────────────────────────────────────────

async function handleTool(name: string, args: Record<string, unknown>) {
  const sb = createAdminClient();

  // ── 직원 ──────────────────────────────────────────────────────────────────
  if (name === "list_employees") {
    const isActive = args.is_active !== false;
    const { data, error } = await sb
      .from("employees")
      .select("id, name, department, position, email, phone, employee_type, is_active")
      .eq("is_active", isActive)
      .order("name");
    if (error) return err(error.message);

    const rows = (data ?? [])
      .map(
        (e: Record<string, unknown>) =>
          `• ${e.name} (${e.department ?? "-"} / ${e.position ?? "-"}) [ID: ${e.id}]`
      )
      .join("\n");
    return ok(`직원 목록 (${data?.length ?? 0}명):\n${rows || "(없음)"}`);
  }

  // ── 고객 ──────────────────────────────────────────────────────────────────
  if (name === "list_customers") {
    const limit = (args.limit as number) ?? 20;
    let query = sb
      .from("customers")
      .select("id, name, customer_type, contact_name, contact_phone, contact_email, memo")
      .order("name")
      .limit(limit);

    if (args.query) {
      query = query.or(
        `name.ilike.%${args.query}%,contact_name.ilike.%${args.query}%`
      );
    }

    const { data, error } = await query;
    if (error) return err(error.message);

    const rows = (data ?? [])
      .map(
        (c: Record<string, unknown>) =>
          `• ${c.name} [${c.customer_type ?? ""}] 담당: ${c.contact_name ?? "-"} ${c.contact_phone ?? ""} [ID: ${c.id}]`
      )
      .join("\n");
    return ok(`고객 목록 (${data?.length ?? 0}건):\n${rows || "(없음)"}`);
  }

  if (name === "create_customer") {
    const payload: Record<string, unknown> = {
      name: args.name,
      customer_type: (args.customer_type as string) ?? "법인",
      contact_name: args.contact_name ?? null,
      contact_email: args.contact_email ?? null,
      contact_phone: args.contact_phone ?? null,
      representative_name: args.representative_name ?? null,
      business_number: args.business_number ?? null,
      address: args.address ?? null,
      memo: args.memo ?? null,
    };

    const { data, error } = await sb
      .from("customers")
      .insert(payload)
      .select("id, name")
      .single();
    if (error) return err(error.message);

    return ok(
      `✅ 고객 등록 완료!\n이름: ${(data as Record<string, unknown>).name}\nID: ${(data as Record<string, unknown>).id}`
    );
  }

  if (name === "update_customer") {
    const { id, ...fields } = args;
    const payload: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      if (v !== undefined) payload[k] = v;
    }

    const { error } = await sb.from("customers").update(payload).eq("id", id as string);
    if (error) return err(error.message);
    return ok(`✅ 고객 정보가 수정되었습니다. [ID: ${id}]`);
  }

  // ── 프로젝트 ───────────────────────────────────────────────────────────────
  if (name === "list_projects") {
    const limit = (args.limit as number) ?? 20;
    let query = sb
      .from("projects")
      .select(
        "id, project_number, name, status, start_date, end_date, manager, customers(name)"
      )
      .order("created_at", { ascending: false })
      .limit(limit);

    if (args.status) query = query.eq("status", args.status as string);
    if (args.query) query = query.ilike("name", `%${args.query}%`);

    const { data, error } = await query;
    if (error) return err(error.message);

    let rows = data ?? [];
    if (args.customer_name) {
      rows = rows.filter((p: Record<string, unknown>) => {
        const cn = args.customer_name as string;
        const customers = p.customers as Record<string, unknown> | null;
        return customers && typeof customers.name === "string" &&
          customers.name.includes(cn);
      });
    }

    const lines = rows
      .map((p: Record<string, unknown>) => {
        const customers = p.customers as Record<string, unknown> | null;
        return `• [${p.project_number ?? ""}] ${p.name} | ${p.status ?? "-"} | 고객: ${customers?.name ?? "-"} [ID: ${p.id}]`;
      })
      .join("\n");
    return ok(`프로젝트 목록 (${rows.length}건):\n${lines || "(없음)"}`);
  }

  if (name === "create_project") {
    const customerId = await resolveCustomerId(
      sb,
      args.customer_id as string | undefined,
      args.customer_name as string | undefined
    );

    const payload: Record<string, unknown> = {
      name: args.name,
      customer_id: customerId,
      status: (args.status as string) ?? "진행중",
      start_date: args.start_date ?? null,
      end_date: args.end_date ?? null,
      description: args.description ?? null,
      manager: args.manager ?? null,
    };

    const { data, error } = await sb
      .from("projects")
      .insert(payload)
      .select("id, project_number, name")
      .single();
    if (error) return err(error.message);

    const d = data as Record<string, unknown>;
    return ok(
      `✅ 프로젝트 등록 완료!\n프로젝트 번호: ${d.project_number}\n이름: ${d.name}\nID: ${d.id}`
    );
  }

  if (name === "update_project") {
    const { id, ...fields } = args;
    const payload: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      if (v !== undefined) payload[k] = v;
    }
    const { error } = await sb.from("projects").update(payload).eq("id", id as string);
    if (error) return err(error.message);
    return ok(`✅ 프로젝트가 수정되었습니다. [ID: ${id}]`);
  }

  // ── 할일 ───────────────────────────────────────────────────────────────────
  if (name === "list_tasks") {
    const limit = (args.limit as number) ?? 30;
    let query = sb
      .from("tasks")
      .select("id, title, status, priority, due_date, assigned_to, projects(name)")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (args.status) query = query.eq("status", args.status as string);
    if (args.project_id) query = query.eq("project_id", args.project_id as string);
    if (args.query) query = query.ilike("title", `%${args.query}%`);

    const { data, error } = await query;
    if (error) return err(error.message);

    const lines = (data ?? [])
      .map((t: Record<string, unknown>) => {
        const projects = t.projects as Record<string, unknown> | null;
        return `• [${t.status}] ${t.title} | 우선순위: ${t.priority ?? "-"} | 마감: ${t.due_date ?? "-"} | 프로젝트: ${projects?.name ?? "-"} [ID: ${t.id}]`;
      })
      .join("\n");
    return ok(`할일 목록 (${data?.length ?? 0}건):\n${lines || "(없음)"}`);
  }

  if (name === "create_task") {
    const projectId = await resolveProjectId(
      sb,
      args.project_id as string | undefined,
      args.project_name as string | undefined
    );

    const payload: Record<string, unknown> = {
      title: args.title,
      description: args.description ?? null,
      status: (args.status as string) ?? "할 일",
      priority: (args.priority as string) ?? "보통",
      due_date: args.due_date ?? null,
      project_id: projectId,
    };

    const { data, error } = await sb
      .from("tasks")
      .insert(payload)
      .select("id, title, status")
      .single();
    if (error) return err(error.message);

    const d = data as Record<string, unknown>;

    // 담당자 할당
    if (args.assignee_name) {
      const ids = await resolveEmployeeIds(sb, [args.assignee_name as string]);
      if (ids.length > 0) {
        await sb.from("task_assignees").insert({ task_id: d.id, employee_id: ids[0] });
      }
    }

    return ok(`✅ 할일 등록 완료!\n제목: ${d.title}\n상태: ${d.status}\nID: ${d.id}`);
  }

  if (name === "update_task") {
    const { id, ...fields } = args;
    const payload: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      if (v !== undefined) payload[k] = v;
    }
    const { error } = await sb.from("tasks").update(payload).eq("id", id as string);
    if (error) return err(error.message);
    return ok(`✅ 할일이 수정되었습니다. [ID: ${id}]`);
  }

  // ── 일정 ───────────────────────────────────────────────────────────────────
  if (name === "list_schedules") {
    const limit = (args.limit as number) ?? 20;
    const startDate = (args.start_date as string) ?? today();

    let query = sb
      .from("schedules")
      .select(
        "id, title, start_at, end_at, all_day, category, location, projects(name), customers(name)"
      )
      .gte("start_at", `${startDate}T00:00:00`)
      .order("start_at")
      .limit(limit);

    if (args.end_date) {
      query = query.lte("start_at", `${args.end_date}T23:59:59`);
    }
    if (args.category) query = query.eq("category", args.category as string);

    const { data, error } = await query;
    if (error) return err(error.message);

    const lines = (data ?? [])
      .map((s: Record<string, unknown>) => {
        const projects = s.projects as Record<string, unknown> | null;
        const customers = s.customers as Record<string, unknown> | null;
        const start = new Date(s.start_at as string).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
        return `• ${start} | ${s.title} | ${s.location ?? "-"} | 프로젝트: ${projects?.name ?? "-"} [ID: ${s.id}]`;
      })
      .join("\n");
    return ok(`일정 목록 (${data?.length ?? 0}건):\n${lines || "(없음)"}`);
  }

  if (name === "create_schedule") {
    const allDay = Boolean(args.all_day);
    const startAt = parseDateTime(args.start_at as string);
    let endAt = args.end_at
      ? parseDateTime(args.end_at as string)
      : allDay
      ? startAt
      : addHours(startAt, 1);

    // 종일 일정이면 종료를 당일 23:59로
    if (allDay) {
      const dateOnly = startAt.slice(0, 10);
      endAt = `${dateOnly}T23:59:00+09:00`;
    }

    const projectId = await resolveProjectId(
      sb,
      args.project_id as string | undefined,
      undefined
    );
    const customerId = await resolveCustomerId(
      sb,
      args.customer_id as string | undefined,
      undefined
    );

    // 참석자 조회
    const attendeeNames = (args.attendee_names as string[]) ?? [];
    const attendeeIds = await resolveEmployeeIds(sb, attendeeNames);

    // created_by: 첫 번째 active 관리자 사용
    const { data: adminEmp } = await sb
      .from("employees")
      .select("id")
      .eq("employee_type", "관리자")
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();
    const createdBy = adminEmp?.id ?? null;

    const payload: Record<string, unknown> = {
      title: args.title,
      start_at: startAt,
      end_at: endAt,
      all_day: allDay,
      category: (args.category as string) ?? "other",
      description: args.description ?? null,
      location: args.location ?? null,
      project_id: projectId,
      customer_id: customerId,
      created_by: createdBy,
      recurrence_type: "none",
    };

    const { data, error } = await sb
      .from("schedules")
      .insert(payload)
      .select("id, title, start_at")
      .single();
    if (error) return err(error.message);

    const d = data as Record<string, unknown>;

    // 참석자 저장
    if (attendeeIds.length > 0) {
      await sb.from("schedule_attendees").insert(
        attendeeIds.map((eid) => ({ schedule_id: d.id, employee_id: eid }))
      );
    }

    const startStr = new Date(d.start_at as string).toLocaleString("ko-KR", {
      timeZone: "Asia/Seoul",
    });
    return ok(
      `✅ 일정 등록 완료!\n제목: ${d.title}\n시작: ${startStr}\nID: ${d.id}`
    );
  }

  // ── 매출 ───────────────────────────────────────────────────────────────────
  if (name === "list_revenues") {
    const limit = (args.limit as number) ?? 20;
    let query = sb
      .from("revenues")
      .select("id, title, total_amount, revenue_date, is_paid, projects(name)")
      .order("revenue_date", { ascending: false })
      .limit(limit);

    if (args.is_paid !== undefined) query = query.eq("is_paid", args.is_paid as boolean);
    if (args.project_id) query = query.eq("project_id", args.project_id as string);

    const { data, error } = await query;
    if (error) return err(error.message);

    const lines = (data ?? [])
      .map((r: Record<string, unknown>) => {
        const projects = r.projects as Record<string, unknown> | null;
        const amt = Number(r.total_amount).toLocaleString("ko-KR");
        return `• ${r.revenue_date} | ${r.title} | ${amt}원 | ${r.is_paid ? "입금완료" : "미입금"} | 프로젝트: ${projects?.name ?? "-"} [ID: ${r.id}]`;
      })
      .join("\n");
    return ok(`매출 목록 (${data?.length ?? 0}건):\n${lines || "(없음)"}`);
  }

  if (name === "create_revenue") {
    const projectId = await resolveProjectId(
      sb,
      args.project_id as string | undefined,
      args.project_name as string | undefined
    );

    const totalAmount = args.total_amount as number;
    const vatIncluded = args.vat_included !== false;
    const supplyAmount = vatIncluded
      ? Math.round(totalAmount / 1.1)
      : totalAmount;
    const vatAmount = vatIncluded ? totalAmount - supplyAmount : 0;

    const payload: Record<string, unknown> = {
      title: args.title,
      total_amount: totalAmount,
      supply_amount: supplyAmount,
      vat_amount: vatAmount,
      revenue_date: args.revenue_date,
      vat_included: vatIncluded,
      project_id: projectId,
      is_paid: (args.is_paid as boolean) ?? false,
      expected_payment_date: args.expected_payment_date ?? null,
    };

    const { data, error } = await sb
      .from("revenues")
      .insert(payload)
      .select("id, title, total_amount")
      .single();
    if (error) return err(error.message);

    const d = data as Record<string, unknown>;
    const amt = Number(d.total_amount).toLocaleString("ko-KR");
    return ok(`✅ 매출 등록 완료!\n항목: ${d.title}\n금액: ${amt}원\nID: ${d.id}`);
  }

  // ── 미팅 ───────────────────────────────────────────────────────────────────
  if (name === "list_meetings") {
    const limit = (args.limit as number) ?? 20;
    let query = sb
      .from("meetings")
      .select("id, title, status, started_at, ended_at, projects(name), customers(name)")
      .order("started_at", { ascending: false })
      .limit(limit);

    if (args.project_id) query = query.eq("project_id", args.project_id as string);
    if (args.customer_id) query = query.eq("customer_id", args.customer_id as string);

    const { data, error } = await query;
    if (error) return err(error.message);

    const lines = (data ?? [])
      .map((m: Record<string, unknown>) => {
        const projects = m.projects as Record<string, unknown> | null;
        const customers = m.customers as Record<string, unknown> | null;
        const dt = m.started_at
          ? new Date(m.started_at as string).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })
          : "-";
        return `• ${dt} | ${m.title} | 프로젝트: ${projects?.name ?? "-"} | 고객: ${customers?.name ?? "-"} [ID: ${m.id}]`;
      })
      .join("\n");
    return ok(`미팅 목록 (${data?.length ?? 0}건):\n${lines || "(없음)"}`);
  }

  if (name === "create_meeting") {
    const projectId = await resolveProjectId(
      sb,
      args.project_id as string | undefined,
      args.project_name as string | undefined
    );
    const customerId = await resolveCustomerId(
      sb,
      args.customer_id as string | undefined,
      args.customer_name as string | undefined
    );

    const now = new Date().toISOString();
    const title =
      (args.title as string | undefined)?.trim() ||
      `미팅 ${new Date().toLocaleDateString("ko-KR")} ${new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}`;

    const payload: Record<string, unknown> = {
      title,
      transcript: args.transcript,
      summary: (args.summary as string) ?? "",
      status: "완료",
      project_id: projectId,
      customer_id: customerId,
      started_at: args.started_at ?? now,
      ended_at: args.ended_at ?? now,
    };

    const { data, error } = await sb
      .from("meetings")
      .insert(payload)
      .select("id, title")
      .single();
    if (error) return err(error.message);

    const d = data as Record<string, unknown>;
    return ok(`✅ 미팅 기록 완료!\n제목: ${d.title}\nID: ${d.id}`);
  }

  // ── 노트/메모 ──────────────────────────────────────────────────────────────
  if (name === "create_note") {
    const projectId = await resolveProjectId(
      sb,
      args.project_id as string | undefined,
      args.project_name as string | undefined
    );
    const customerId = await resolveCustomerId(
      sb,
      args.customer_id as string | undefined,
      args.customer_name as string | undefined
    );

    const content = args.content as string;
    const title =
      (args.title as string | undefined)?.trim() ||
      content.split("\n")[0].slice(0, 50);

    // 작성자: 첫 번째 관리자
    const { data: adminEmp } = await sb
      .from("employees")
      .select("id, name")
      .eq("employee_type", "관리자")
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();

    const payload: Record<string, unknown> = {
      title,
      content,
      project_id: projectId,
      customer_id: customerId,
      author_employee_id: adminEmp?.id ?? null,
      author_name: (adminEmp as Record<string, unknown> | null)?.name ?? "MCP",
    };

    const { data, error } = await sb
      .from("notes")
      .insert(payload)
      .select("id, title")
      .single();
    if (error) return err(error.message);

    const d = data as Record<string, unknown>;
    return ok(`✅ 메모 등록 완료!\n제목: ${d.title}\nID: ${d.id}`);
  }

  return err(`알 수 없는 tool: ${name}`);
}

// ─── MCP 서버 시작 ──────────────────────────────────────────────────────────

const server = new Server(
  { name: "yunbiseo", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  try {
    return await handleTool(name, (args ?? {}) as Record<string, unknown>);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return err(msg);
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
process.stderr.write("✅ 윤비서 MCP 서버 시작됨\n");
