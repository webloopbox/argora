import { NavLink, Outlet } from "react-router-dom";
import { motion } from "framer-motion";
import { ArgoraMark } from "../../components/ArgoraMark";
import { ui } from "../../texts/ui";

// Standalone shell for /logowanie and /rejestracja - intentionally no
// TopBar so first-time visitors aren't distracted by signed-out nav.
// Renders a single centred card on a plain background.
export function AuthLayout() {
  return (
    <div className="relative flex min-h-full items-center justify-center overflow-hidden bg-default-50 px-4 py-12 text-default-900 dark:bg-zinc-950 dark:text-zinc-100">

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="relative z-10 w-full max-w-md"
      >
        <NavLink
          to="/"
          className="mb-8 flex items-center justify-center gap-2"
        >
          <ArgoraMark size={30} />
          <span className="text-xl font-bold tracking-tight text-default-900 dark:text-zinc-50">
            {ui.app.name}
          </span>
        </NavLink>

        <div className="rounded-3xl border border-default-100 bg-white/85 p-8 shadow-2xl backdrop-blur-xl dark:border-zinc-800 dark:bg-zinc-900/90">
          <Outlet />
        </div>
      </motion.div>
    </div>
  );
}
