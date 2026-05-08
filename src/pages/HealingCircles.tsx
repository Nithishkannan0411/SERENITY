import { useState, useEffect, useRef } from "react";
import { Users, Plus, Send, LogIn, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";

interface Circle {
  id: string;
  title: string;
  description: string | null;
  topic: string;
  creator_id: string;
  max_members: number;
  created_at: string;
}

interface CircleMessage {
  id: string;
  content: string;
  user_id: string;
  created_at: string;
}

const topics = ["Anxiety Support", "Gratitude Practice", "Mindfulness", "Self-Care", "Grief & Loss", "General"];

const HealingCircles = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [circles, setCircles] = useState<Circle[]>([]);
  const [activeCircle, setActiveCircle] = useState<Circle | null>(null);
  const [messages, setMessages] = useState<CircleMessage[]>([]);
  const [msgInput, setMsgInput] = useState("");
  const [memberCount, setMemberCount] = useState<Record<string, number>>({});
  const [isMember, setIsMember] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newTopic, setNewTopic] = useState("General");
  const [dialogOpen, setDialogOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadCircles();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!activeCircle) return;
    loadMessages(activeCircle.id);
    checkMembership(activeCircle.id);

    const channel = supabase
      .channel(`circle-${activeCircle.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "circle_messages", filter: `circle_id=eq.${activeCircle.id}` }, (payload) => {
        setMessages((prev) => [...prev, payload.new as CircleMessage]);
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [activeCircle?.id]);

  const loadCircles = async () => {
    const { data } = await supabase.from("circles").select("*").order("created_at", { ascending: false });
    if (data) {
      setCircles(data as Circle[]);
      // Get member counts
      const counts: Record<string, number> = {};
      for (const c of data) {
        const { count } = await supabase.from("circle_members").select("*", { count: "exact", head: true }).eq("circle_id", c.id);
        counts[c.id] = count || 0;
      }
      setMemberCount(counts);
    }
  };

  const loadMessages = async (circleId: string) => {
    const { data } = await supabase.from("circle_messages").select("*").eq("circle_id", circleId).order("created_at");
    if (data) setMessages(data as CircleMessage[]);
  };

  const checkMembership = async (circleId: string) => {
    if (!user) return setIsMember(false);
    const { data } = await supabase.from("circle_members").select("id").eq("circle_id", circleId).eq("user_id", user.id).maybeSingle();
    setIsMember(!!data);
  };

  const joinCircle = async () => {
    if (!user || !activeCircle) return;
    await supabase.from("circle_members").insert({ circle_id: activeCircle.id, user_id: user.id } as any);
    setIsMember(true);
    toast({ title: "Joined circle! 🌿" });
  };

  const leaveCircle = async () => {
    if (!user || !activeCircle) return;
    await supabase.from("circle_members").delete().eq("circle_id", activeCircle.id).eq("user_id", user.id);
    setIsMember(false);
    setActiveCircle(null);
    setMessages([]);
  };

  const sendMessage = async () => {
    if (!msgInput.trim() || !user || !activeCircle) return;
    await supabase.from("circle_messages").insert({ circle_id: activeCircle.id, user_id: user.id, content: msgInput } as any);
    setMsgInput("");
  };

  const createCircle = async () => {
    if (!user || !newTitle.trim()) return;
    const { data } = await supabase.from("circles").insert({ creator_id: user.id, title: newTitle, description: newDesc, topic: newTopic } as any).select().single();
    if (data) {
      // Auto-join as member
      await supabase.from("circle_members").insert({ circle_id: data.id, user_id: user.id } as any);
      setDialogOpen(false);
      setNewTitle("");
      setNewDesc("");
      loadCircles();
      toast({ title: "Circle created! 🌸" });
    }
  };

  if (!user) {
    return (
      <div className="container mx-auto flex flex-col items-center justify-center gap-4 py-24 px-4 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-mint">
          <Users className="h-8 w-8 text-mint-foreground" />
        </div>
        <h1 className="text-3xl font-bold">Healing Circles</h1>
        <p className="max-w-md text-muted-foreground">Please sign in to join or create healing circles.</p>
        <Button onClick={() => window.location.href = "/auth"} className="rounded-xl">Sign In</Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Healing Circles</h1>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button className="rounded-xl gap-2"><Plus className="h-4 w-4" /> Create Circle</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Create a Healing Circle</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Title</Label>
                <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Circle name" />
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="What is this circle about?" />
              </div>
              <div className="space-y-2">
                <Label>Topic</Label>
                <select value={newTopic} onChange={(e) => setNewTopic(e.target.value)} className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm">
                  {topics.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <Button onClick={createCircle} className="w-full rounded-xl">Create Circle</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Circle List */}
        <div className="lg:col-span-1 space-y-3">
          {circles.map((circle) => (
            <motion.div key={circle.id} whileHover={{ scale: 1.02 }}>
              <Card
                className={`cursor-pointer transition-all ${activeCircle?.id === circle.id ? "border-primary shadow-md" : "border-border/50 hover:shadow-sm"}`}
                onClick={() => setActiveCircle(circle)}
              >
                <CardContent className="p-4">
                  <h3 className="font-semibold">{circle.title}</h3>
                  <p className="text-xs text-muted-foreground mt-1">{circle.topic} · {memberCount[circle.id] || 0} members</p>
                  {circle.description && <p className="text-sm text-muted-foreground mt-2 line-clamp-2">{circle.description}</p>}
                </CardContent>
              </Card>
            </motion.div>
          ))}
          {circles.length === 0 && (
            <p className="text-center text-muted-foreground py-8">No circles yet. Create the first one!</p>
          )}
        </div>

        {/* Chat Area */}
        <div className="lg:col-span-2">
          {activeCircle ? (
            <Card className="border-border/50">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <div>
                  <CardTitle className="text-lg">{activeCircle.title}</CardTitle>
                  <p className="text-xs text-muted-foreground">{activeCircle.topic}</p>
                </div>
                {isMember ? (
                  <Button variant="outline" size="sm" onClick={leaveCircle} className="rounded-xl gap-1">
                    <LogOut className="h-3 w-3" /> Leave
                  </Button>
                ) : (
                  <Button size="sm" onClick={joinCircle} className="rounded-xl gap-1">
                    <LogIn className="h-3 w-3" /> Join
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {isMember ? (
                  <>
                    <div className="h-80 overflow-y-auto rounded-xl bg-muted/30 p-3 space-y-2 mb-3">
                      {messages.map((msg) => (
                        <div key={msg.id} className={`flex ${msg.user_id === user.id ? "justify-end" : "justify-start"}`}>
                          <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${
                            msg.user_id === user.id ? "bg-primary text-primary-foreground" : "bg-card border border-border/50"
                          }`}>
                            {msg.content}
                          </div>
                        </div>
                      ))}
                      <div ref={messagesEndRef} />
                    </div>
                    <div className="flex gap-2">
                      <Input
                        value={msgInput}
                        onChange={(e) => setMsgInput(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                        placeholder="Share your thoughts…"
                        className="rounded-xl"
                      />
                      <Button onClick={sendMessage} className="rounded-xl" size="icon">
                        <Send className="h-4 w-4" />
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-center text-muted-foreground py-12">Join this circle to see messages and participate.</p>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="flex items-center justify-center h-80 text-muted-foreground">
              Select a circle to start chatting
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default HealingCircles;
