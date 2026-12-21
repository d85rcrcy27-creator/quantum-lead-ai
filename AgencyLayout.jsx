import React from "react";
import { Outlet, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import BottomNav from "./BottomNav";

export default function AgencyLayout() {
  const location = useLocation();
  return (
    <div className="min-h-screen pb-20">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
      >
        <Outlet />
      </motion.div>
      <BottomNav />
    </div>
  );
}