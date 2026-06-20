"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export async function saveMemo(deploymentId: string, memo: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("vercel_deployment_notes")
    .update({ memo })
    .eq("deployment_id", deploymentId);
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/vercel-deployments");
}

export async function addDeployment(data: {
  deployment_id: string;
  url: string;
  commit_message: string;
  state: string;
  target: string;
  deployed_at: string;
  project_name: string;
}) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("vercel_deployment_notes")
    .insert({ ...data, memo: "" });
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/vercel-deployments");
}

export async function deleteDeployment(deploymentId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("vercel_deployment_notes")
    .delete()
    .eq("deployment_id", deploymentId);
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/vercel-deployments");
}
