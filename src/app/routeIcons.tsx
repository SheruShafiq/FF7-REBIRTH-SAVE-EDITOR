/**
 * One line icon per route, used by the side menu, Overview cards and page
 * headers so every section is marked the same way.
 */
import { createElement } from "react";
import type { LucideProps } from "lucide-react";

import * as Icons from "../components/ui/icons";
import type { LucideIcon } from "../components/ui/icons";

const ROUTE_ICONS: Record<string, LucideIcon> = {
  "/home": Icons.LayoutDashboard,
  "/gilgamesh": Icons.Castle,
  "/party": Icons.Users,
  "/materia/loadouts": Icons.Repeat,
  "/general": Icons.Settings2,
  "/characters": Icons.UserRound,
  "/materia": Icons.Gem,
  "/weapons": Icons.Sword,
  "/inventory": Icons.Package,
  "/transmuter": Icons.Hammer,
  "/completion": Icons.Trophy,
  "/enemy-intel": Icons.Skull,
  "/mini-games": Icons.Gamepad2,
  "/challenges": Icons.Medal,
  "/events": Icons.Map,
  "/operations": Icons.Wrench,
  "/experimental": Icons.FlaskConical,
};

function routeIcon(path: string): LucideIcon {
  return ROUTE_ICONS[path] ?? Icons.ScrollText;
}

/** Renders the icon for a route path. */
export function RouteGlyph({ path, ...props }: { path: string } & LucideProps) {
  return createElement(routeIcon(path), { strokeWidth: 2, "aria-hidden": true, ...props });
}
