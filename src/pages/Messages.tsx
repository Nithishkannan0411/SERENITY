import { useEffect, useState, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Send, ArrowLeft } from "lucide-react";

interface Conv {
  id: string;
  user_a: string;
  user_b: string;
  last_message_at: string;
  other?: any;
  preview?: string;
}
interface Msg { id: string; conversation_id: string; sender_id: string; content: string; created_at: string; }

const Messages = () => {
  const { conversationId } = useParams<{ conversationId: string }>();
  const { user } = useAuth();
  const nav = useNavigate();
  const [convs, setConvs] = useState<Conv[]>([]);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [other, setOther] = useState<any>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (user) loadConvs(); }, [user]);

  useEffect(() => {
    if (!conversationId || !user) return;
    loadMessages();
    const ch = supabase.channel(`msg-${conversationId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` },
        (p) => setMessages((prev) => [...prev, p.new as Msg]))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [conversationId, user]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const loadConvs = async () => {
    if (!user) return;
    const { data } = await supabase.from("conversations").select("*")
      .or(`user_a.eq.${user.id},user_b.eq.${user.id}`)
      .order("last_message_at", { ascending: false });
    const list = (data || []) as Conv[];
    const otherIds = list.map((c) => c.user_a === user.id ? c.user_b : c.user_a);
    if (otherIds.length) {
      const { data: ps } = await supabase.from("profiles").select("user_id, display_name, username, avatar_url").in("user_id", otherIds);
      const map: Record<string, any> = {};
      (ps || []).forEach((p: any) => { map[p.user_id] = p; });
      setConvs(list.map((c) => ({ ...c, other: map[c.user_a === user.id ? c.user_b : c.user_a] })));
    } else setConvs([]);
  };

  const loadMessages = async () => {
    if (!conversationId || !user) return;
    const { data } = await supabase.from("messages").select("*").eq("conversation_id", conversationId).order("created_at");
    setMessages((data || []) as Msg[]);
    // mark unread incoming as read
    await supabase.from("messages").update({ read_at: new Date().toISOString() } as any)
      .eq("conversation_id", conversationId).neq("sender_id", user.id).is("read_at", null);
    // load other participant
    const { data: c } = await supabase.from("conversations").select("*").eq("id", conversationId).maybeSingle();
    if (c) {
      const otherId = (c as any).user_a === user.id ? (c as any).user_b : (c as any).user_a;
      const { data: p } = await supabase.from("profiles").select("user_id, display_name, username, avatar_url").eq("user_id", otherId).maybeSingle();
      setOther(p);
    }
  };

  const send = async () => {
    if (!user || !conversationId || !text.trim()) return;
    const content = text.trim();
    setText("");
    await supabase.from("messages").insert({ conversation_id: conversationId, sender_id: user.id, content } as any);
    await supabase.from("conversations").update({ last_message_at: new Date().toISOString() } as any).eq("id", conversationId);
    if (other) {
      await supabase.from("notifications").insert({ user_id: other.user_id, actor_id: user.id, type: "message", entity_id: conversationId, message: "sent you a message" } as any);
    }
  };

  if (!user) return <div className="container mx-auto py-12 text-center">Sign in to chat.</div>;

  // List view
  if (!conversationId) {
    return (
      <div className="container mx-auto max-w-xl px-4 py-6">
        <h1 className="text-2xl font-bold mb-4">Messages</h1>
        <Card className="border-border/50 divide-y divide-border/40">
          {convs.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">No conversations yet. Start one from a profile.</p>}
          {convs.map((c) => c.other && (
            <button key={c.id} onClick={() => nav(`/messages/${c.id}`)} className="flex items-center gap-3 w-full p-3 text-left hover:bg-muted/40 transition">
              <Avatar className="h-10 w-10">
                <AvatarImage src={c.other.avatar_url || undefined} />
                <AvatarFallback>{(c.other.display_name || "?")[0]}</AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate">{c.other.display_name || "user"}</p>
                <p className="text-xs text-muted-foreground">{new Date(c.last_message_at).toLocaleString()}</p>
              </div>
            </button>
          ))}
        </Card>
      </div>
    );
  }

  // Chat view
  return (
    <div className="container mx-auto max-w-xl px-4 py-4 flex flex-col h-[calc(100vh-8rem)]">
      <div className="flex items-center gap-3 pb-3 border-b border-border/50">
        <Button variant="ghost" size="icon" onClick={() => nav("/messages")} className="rounded-xl"><ArrowLeft className="h-4 w-4" /></Button>
        {other && (
          <Link to={`/profile/${other.user_id}`} className="flex items-center gap-3 hover:opacity-80">
            <Avatar className="h-9 w-9">
              <AvatarImage src={other.avatar_url || undefined} />
              <AvatarFallback>{(other.display_name || "?")[0]}</AvatarFallback>
            </Avatar>
            <span className="font-semibold">{other.display_name || "user"}</span>
          </Link>
        )}
      </div>
      <div className="flex-1 overflow-y-auto py-4 space-y-2">
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.sender_id === user.id ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[70%] rounded-2xl px-3 py-2 text-sm ${m.sender_id === user.id ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
              {m.content}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <div className="flex gap-2 pt-3 border-t border-border/50">
        <Input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Message…" className="rounded-xl" />
        <Button onClick={send} className="rounded-xl"><Send className="h-4 w-4" /></Button>
      </div>
    </div>
  );
};

export default Messages;