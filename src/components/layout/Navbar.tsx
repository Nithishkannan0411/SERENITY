import { NavLink } from "@/components/NavLink";
import { Heart, Users, MessageCircle, Gamepad2, HandHeart, Menu, X, LogIn, LogOut, Bell, Send, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import logo from "@/assets/serenity-logo.png";

const navItems = [
  { to: "/", label: "Home", icon: Heart },
  { to: "/healing-circles", label: "Healing Circles", icon: Users },
  { to: "/circle", label: "Circle", icon: MessageCircle },
  { to: "/mindplay", label: "MindPlay", icon: Gamepad2 },
  { to: "/lifelink", label: "LifeLink", icon: HandHeart },
];

const Navbar = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, signOut } = useAuth();
  const [unreadNotif, setUnreadNotif] = useState(0);
  const [unreadMsg, setUnreadMsg] = useState(0);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      const { count: n } = await supabase.from("notifications").select("*", { count: "exact", head: true }).eq("user_id", user.id).eq("is_read", false);
      setUnreadNotif(n || 0);
      const { count: m } = await supabase.from("messages").select("*", { count: "exact", head: true }).neq("sender_id", user.id).is("read_at", null);
      setUnreadMsg(m || 0);
    };
    load();
    const ch = supabase.channel("nav-counts")
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user]);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/50 bg-background/80 backdrop-blur-lg">
      <nav className="container mx-auto flex h-16 items-center justify-between px-4">
        <NavLink to="/" className="flex items-center gap-2 text-xl font-bold tracking-tight">
          <img src={logo} alt="Serenity" className="h-9 w-9 rounded-xl" width={36} height={36} />
          <span className="bg-gradient-to-r from-primary to-[hsl(200,70%,60%)] bg-clip-text text-transparent">
            Serenity
          </span>
        </NavLink>

        {/* Desktop nav */}
        <ul className="hidden md:flex items-center gap-1">
          {navItems.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={to === "/"}
                className="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-muted-foreground transition-all hover:bg-muted hover:text-foreground"
                activeClassName="bg-primary/10 text-primary"
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            </li>
          ))}
          <li className="ml-2">
            {user ? (
              <div className="flex items-center gap-1">
                <NavLink to="/messages" className="relative rounded-xl p-2 text-muted-foreground hover:bg-muted hover:text-foreground" activeClassName="bg-primary/10 text-primary">
                  <Send className="h-4 w-4" />
                  {unreadMsg > 0 && <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose px-1 text-[10px] font-bold text-rose-foreground">{unreadMsg}</span>}
                </NavLink>
                <NavLink to="/notifications" className="relative rounded-xl p-2 text-muted-foreground hover:bg-muted hover:text-foreground" activeClassName="bg-primary/10 text-primary">
                  <Bell className="h-4 w-4" />
                  {unreadNotif > 0 && <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose px-1 text-[10px] font-bold text-rose-foreground">{unreadNotif}</span>}
                </NavLink>
                <NavLink to="/friends" className="rounded-xl p-2 text-muted-foreground hover:bg-muted hover:text-foreground" activeClassName="bg-primary/10 text-primary">
                  <UserPlus className="h-4 w-4" />
                </NavLink>
                <Button variant="ghost" size="sm" onClick={signOut} className="rounded-xl gap-2 text-muted-foreground">
                  <LogOut className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <NavLink to="/auth">
                <Button size="sm" className="rounded-xl gap-2">
                  <LogIn className="h-4 w-4" /> Sign In
                </Button>
              </NavLink>
            )}
          </li>
        </ul>

        {/* Mobile toggle */}
        <button
          className="md:hidden rounded-xl p-2 hover:bg-muted transition-colors"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </nav>

      {/* Mobile nav */}
      {mobileOpen && (
        <div className="md:hidden border-t border-border/50 bg-background/95 backdrop-blur-lg animate-fade-in">
          <ul className="container mx-auto flex flex-col gap-1 p-4">
            {navItems.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === "/"}
                  className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-muted-foreground transition-all hover:bg-muted hover:text-foreground"
                  activeClassName="bg-primary/10 text-primary"
                  onClick={() => setMobileOpen(false)}
                >
                  <Icon className="h-5 w-5" />
                  {label}
                </NavLink>
              </li>
            ))}
            <li className="mt-2">
              {user ? (
                <Button variant="ghost" className="w-full rounded-xl gap-2" onClick={() => { signOut(); setMobileOpen(false); }}>
                  <LogOut className="h-4 w-4" /> Sign Out
                </Button>
              ) : (
                <NavLink to="/auth" onClick={() => setMobileOpen(false)}>
                  <Button className="w-full rounded-xl gap-2">
                    <LogIn className="h-4 w-4" /> Sign In
                  </Button>
                </NavLink>
              )}
            </li>
          </ul>
        </div>
      )}
    </header>
  );
};

export default Navbar;
