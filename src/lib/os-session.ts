import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { AppRole } from "@/lib/os-nav";

export type OsSession = {
  userId: string;
  email: string;
  fullName: string;
  title: string | null;
  roles: AppRole[];
  primaryRole: AppRole;
  isOwner: boolean;
  isAdmin: boolean;
  mustChangePassword: boolean;
  tourCompletedAt: string | null;
};

export function useOsSession() {
  return useQuery<OsSession | null>({
    queryKey: ["os-session"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData.user;
      if (!user) return null;

      const [{ data: profile }, { data: roleRows }] = await Promise.all([
        supabase
          .from("profiles")
          .select("full_name, title, email, must_change_password, tour_completed_at")
          .eq("id", user.id)
          .maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", user.id),
      ]);

      const roles = (roleRows ?? []).map((r) => r.role as AppRole);
      return {
        userId: user.id,
        email: profile?.email ?? user.email ?? "",
        fullName: profile?.full_name ?? user.email ?? "Team member",
        title: profile?.title ?? null,
        roles,
        primaryRole: roles[0] ?? "field",
        isOwner: roles.includes("owner_admin"),
        isAdmin: roles.includes("owner_admin") || roles.includes("admin"),
        mustChangePassword: Boolean(profile?.must_change_password),
        tourCompletedAt: profile?.tour_completed_at ?? null,
      };
    },
  });
}

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
