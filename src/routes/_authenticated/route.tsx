import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { usuarioAtual } from "@/lib/auth.functions";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async () => {
    const usuario = await usuarioAtual();
    if (!usuario) throw redirect({ to: "/auth" });
    return { usuario };
  },
  component: () => <Outlet />,
});
