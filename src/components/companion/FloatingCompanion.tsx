import { MessageCircleHeart } from "lucide-react";
import { motion } from "framer-motion";

const FloatingCompanion = () => {
  return (
    <motion.button
      className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition-colors hover:bg-primary/90"
      whileHover={{ scale: 1.1 }}
      whileTap={{ scale: 0.95 }}
      animate={{
        boxShadow: [
          "0 0 0 0 hsl(262 60% 70% / 0.4)",
          "0 0 0 12px hsl(262 60% 70% / 0)",
        ],
      }}
      transition={{
        boxShadow: { duration: 2, repeat: Infinity, ease: "easeInOut" },
      }}
      aria-label="Open AI Companion"
    >
      <MessageCircleHeart className="h-6 w-6" />
    </motion.button>
  );
};

export default FloatingCompanion;
