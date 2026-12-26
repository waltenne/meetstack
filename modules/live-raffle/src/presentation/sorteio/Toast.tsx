import { motion } from "framer-motion";
import { Toast as UiToast } from "@meetstack/ui";
import type { ToastMessage } from "./types.js";

export function Toast({ message }: { message: ToastMessage }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -16 }}
      className="pointer-events-none fixed left-4 right-4 top-4 z-50 mx-auto max-w-xl"
    >
      <UiToast variant={message.type || "info"} title={message.text} />
    </motion.div>
  );
}
