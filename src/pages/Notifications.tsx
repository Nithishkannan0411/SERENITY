import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Heart, MessageCircle, UserPlus, UserCheck, Send, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";

const ICONS: Record<string, any> = {
  like: Heart, comment: MessageCircle, follow: UserPlus, friend_request: UserPlus, friend_accept: UserCheck, message: Send,
};

const Notifications = () => {
  const { user } = useAuth();
  const [items, setItems] = useState<any[]>([]);

  useEffect(() => { if (user) load(); }, [user]);

  const load = async () => {
    if (!user) return;
    const { data } = await supabase.from("notifications").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50);
    const actorIds = Array.from(new Set((data || []).map((n: any) => n.actor_id).filter(Boolean)));
    const { data: ps } = actorIds.length
      ? await supabase.from("profiles").select("user_id, display_name, username, avatar_url").in("user_id", actorIds)
      : { data: [] };
    const map: Record<string, any> = {};
    (ps || []).forEach((p: any) => { map[p.user_id] = p; });
    setItems((data || []).map((n: any) => ({ ...n, actor: map[n.actor_id] })));
  };

  const markAllRead = async () => {
    if (!user) return;
    await supabase.from("notifications").update({ is_read: true } as any).eq("user_id", user.id).eq("is_read", false);
    load();
  };

  if (!user) return <div className="container mx-auto py-12 text-center">Sign in to see notifications.</div>;

  return (
    <div className="container mx-auto max-w-xl px-4 py-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Notifications</h1>
        <Button size="sm" variant="ghost" onClick={markAllRead} className="rounded-xl">Mark all read</Button>
      </div>
      <Card className="border-border/50 divide-y divide-border/40">
        {items.length === 0 && (
          <div className="p-12 text-center text-muted-foreground">
            <Bell className="h-10 w-10 mx-auto mb-2 opacity-40" />
            <p>No notifications yet</p>
          </div>
        )}
        {items.map((n) => {
          const Icon = ICONS[n.type] || Bell;
          const link = n.type === "message" && n.entity_id ? `/messages/${n.entity_id}` : n.actor ? `/profile/${n.actor.user_id}` : "#";
          return (
            <Link to={link} key={n.id} className={`flex items-center gap-3 p-3 hover:bg-muted/40 transition ${!n.is_read ? "bg-primary/5" : ""}`}>
              <div className="relative">
                <Avatar className="h-10 w-10">
                  <AvatarImage src={n.actor?.avatar_url || undefined} />
                  <AvatarFallback>{(n.actor?.display_name || "?")[0]}</AvatarFallback>
                </Avatar>
                <div className="absolute -bottom-1 -right-1 rounded-full bg-primary text-primary-foreground p-1">
                  <Icon className="h-3 w-3" />
                </div>
              </div>
              <div className="flex-1 min-w-0 text-sm">
                <span className="font-semibold">{n.actor?.display_name || "Someone"}</span>{" "}
                <span className="text-muted-foreground">{n.message}</span>
                <p className="text-xs text-muted-foreground">{new Date(n.created_at).toLocaleString()}</p>
              </div>
              {!n.is_read && <span className="h-2 w-2 rounded-full bg-primary" />}
            </Link>
          );
        })}
      </Card>
    </div>
  );
};

export default Notifications;