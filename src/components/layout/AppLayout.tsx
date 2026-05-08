import { Outlet } from "react-router-dom";
import Navbar from "./Navbar";
import FairyCompanion from "@/components/companion/FairyCompanion";

const AppLayout = () => {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <FairyCompanion />
    </div>
  );
};

export default AppLayout;
