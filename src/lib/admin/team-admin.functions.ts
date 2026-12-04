import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { AppRole } from "@/lib/os-nav";

export type CreateTeamMemberInput = {
  fullName: string;
  email: string;
  title: string;
  phone: string;
  password: string;
  roles: AppRole[];
};

export const createTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: CreateTeamMemberInput) => input)
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("is_admin");
    if (!isAdmin) throw new Error("Only Owner or Admin can add team members.");

    const { data: isOwner } = await context.supabase.rpc("is_owner");
    if (data.roles.includes("owner_admin") && !isOwner) {
      throw new Error("Only the Owner can assign the Owner role.");
    }
    if (!data.roles.length) {
      throw new Error("Select at least one role.");
    }

    const email = data.email.trim().toLowerCase();
    const fullName = data.fullName.trim();
    if (!email || !fullName || data.password.trim().length < 8) {
      throw new Error("Name, email and a temporary password (8+ characters) are required.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: data.password.trim(),
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (createError || !created.user) {
      throw new Error(createError?.message ?? "Could not create user.");
    }

    const userId = created.user.id;
    await supabaseAdmin
      .from("profiles")
      .upsert({
        id: userId,
        email,
        full_name: fullName,
        title: data.title.trim() || null,
        phone: data.phone.trim() || null,
        must_change_password: true,
        is_active: true,
      });

    const { error: rolesError } = await supabaseAdmin
      .from("user_roles")
      .insert(data.roles.map((role) => ({ user_id: userId, role })));
    if (rolesError) throw new Error(rolesError.message);

    return { userId, email };
  });