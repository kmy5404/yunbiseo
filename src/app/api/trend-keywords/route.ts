import { createRouteAuthErrorResponse, requireRouteUser } from "@/lib/route-auth";

export async function GET() {
  const { supabase, user, authUnavailable } = await requireRouteUser();
  if (!user) return createRouteAuthErrorResponse(authUnavailable);

  const { data, error } = await supabase
    .from("trend_keywords")
    .select("id, keyword, category, created_at")
    .order("category")
    .order("keyword");

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ data });
}

export async function POST(request: Request) {
  const { supabase, user, authUnavailable } = await requireRouteUser();
  if (!user) return createRouteAuthErrorResponse(authUnavailable);

  const { keyword, category } = await request.json();
  if (!keyword?.trim()) {
    return Response.json({ error: "키워드를 입력해주세요." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("trend_keywords")
    .insert({ keyword: keyword.trim(), category: category?.trim() || null })
    .select("id, keyword, category, created_at")
    .single();

  if (error) {
    if (error.code === "23505") {
      return Response.json({ error: "이미 등록된 키워드입니다." }, { status: 409 });
    }
    return Response.json({ error: error.message }, { status: 500 });
  }
  return Response.json({ data }, { status: 201 });
}
