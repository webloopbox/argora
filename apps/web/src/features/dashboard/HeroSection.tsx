import { Button } from "@heroui/react";
import { PlusCircle } from "lucide-react";
import { motion } from "framer-motion";
import { ui } from "../../texts/ui";
import { HeroGraphBackdrop } from "./HeroGraphBackdrop";

interface HeroSectionProps {
  isAuthenticated: boolean;
  onSignIn: () => void;
  onCreateDebate: () => void;
}

export function HeroSection({
  isAuthenticated,
  onSignIn,
  onCreateDebate,
}: HeroSectionProps) {

  return (
    <section className="relative overflow-hidden">
      <HeroGraphBackdrop />

      <div className="relative mx-auto w-full max-w-7xl px-4 pb-6 pt-8 sm:px-6 sm:pb-10 sm:pt-20">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="max-w-3xl"
        >
          <h1 className="text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl md:text-6xl dark:text-zinc-100">
            {ui.dashboard.heroTitle}
          </h1>
          <p className="mt-5 max-w-2xl text-base text-default-600 sm:text-lg dark:text-zinc-400">
            {ui.dashboard.heroSubtitle}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {isAuthenticated ? (
              <Button
                variant="primary"
                size="lg"
                onPress={onCreateDebate}
                className="shadow-lg"
              >
                <PlusCircle size={18} />
                {ui.dashboard.startDebate}
              </Button>
            ) : (
              <Button
                variant="primary"
                size="lg"
                onPress={onSignIn}
                className="shadow-lg"
              >
                {ui.auth.signInToParticipate}
              </Button>
            )}
            <Button
              variant="outline"
              size="lg"
              className="dark:border-zinc-600"
              onPress={() => {
                const el = document.getElementById("debates-grid");
                el?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              {ui.dashboard.browseFeed}
            </Button>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
