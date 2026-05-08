import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Search, UserCheck, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Person {
  user_id: string;
  display_name: string;
  username: string | null;
  avatar_url: string | null;
}

const Friends = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [requests, setRequests] = useState<any[]>([]);
  const [friends, setFriends] = useState<Person[]>([]);
  const [suggestions, setSuggestions] = useState<Person[]>([]);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<Person[]>([]);

  useEffect(() => { if (user) load(); }, [user]);

  const load = async () => {
    if (!user) return;
    // pending incoming requests
    const { data: reqs } = await supabase.from("friend_requests").select("*")
      .eq("receiver_id", user.id).eq("status", "pending");
    const senderIds = (reqs || []).map((r: any) => r.sender_id);
    const { data: senders } = senderIds.length
      ? await supabase.from("profiles").select("user_id, display_name, username, avatar_url").in("user_id", senderIds)
      : { data: [] };
    const senderMap: Record<string, Person> = {};
    (senders || []).forEach((p: any) => { senderMap[p.user_id] = p; });
    setRequests((reqs || []).map((r: any) => ({ ...r, sender: senderMap[r.sender_id] })));

    // friends
    const { data: fs } = await supabase.from("friendships").select("*")
      .or(`user_a.eq.${user.id},user_b.eq.${user.id}`);
    const friendIds = (fs || []).map((f: any) => f.user_a === user.id ? f.user_b : f.user_a);
    if (friendIds.length) {
      const { data: fp } = await supabase.from("profiles").select("user_id, display_name, username, avatar_url").in("user_id", friendIds);
      setFriends((fp || []) as Person[]);
    } else setFriends([]);

    // suggestions: profiles not friend & not me
    const { data: all } = await supabase.from("profiles").select("user_id, display_name, username, avatar_url").neq("user_id", user.id).limit(20);
    const exclude = new Set(friendIds);
    setSuggestions((all || []).filter((p: any) => !exclude.has(p.user_id)) as Person[]);
  };

  const respond = async (requestId: string, status: "accepted" | "declined", senderId: string) => {
    await supabase.from("friend_requests").update({ status } as any).eq("id", requestId);
    if (status === "accepted" && user) {
      await supabase.from("notifications").insert({ user_id: senderId, actor_id: user.id, type: "friend_accept", message: "accepted your friend request" } as any);
    }
    toast({ title: status === "accepted" ? "Friend added" : "Request declined" });
    load();
  };

  const sendRequest = async (toId: string) => {
    if (!user) return;
    await supabase.from("friend_requests").insert({ sender_id: user.id, receiver_id: toId } as any);
    await supabase.from("notifications").insert({ user_id: toId, actor_id: user.id, type: "friend_request", message: "sent you a friend request" } as any);
    toast({ title: "Request sent" });
  };

  const doSearch = async () => {
    if (!search.trim() || !user) { setResults([]); return; }
    const q = `%${search.trim()}%`;
    const { data } = await supabase.from("profiles")
      .select("user_id, display_name, username, avatar_url")
      .or(`display_name.ilike.${q},username.ilike.${q}`)
      .neq("user_id", user.id)
      .limit(20);
    setResults((data || []) as Person[]);
  };

  if (!user) return <div className="container mx-auto py-12 text-center">Sign in to see friends.</div>;

  const PersonRow = ({ p, action }: { p: Person; action: React.ReactNode }) => (
    <div className="flex items-center gap-3 py-2">
      <Link to={`/profile/${p.user_id}`}>
        <Avatar className="h-10 w-10">
          <AvatarImage src={p.avatar_url || undefined} />
          <AvatarFallback>{(p.display_name || "?")[0]}</AvatarFallback>
        </Avatar>
      </Link>
      <Link to={`/profile/${p.user_id}`} className="flex-1 min-w-0">
        <p className="text-sm font-semibold truncate">{p.display_name || "user"}</p>
        {p.username && <p className="text-xs text-muted-foreground truncate">@{p.username}</p>}
      </Link>
      {action}
    </div>
  );

  return (
    <div className="container mx-auto max-w-xl px-4 py-6">
      <h1 className="text-2xl font-bold mb-4">Friends</h1>
      <Tabs defaultValue="requests">
        <TabsList className="rounded-xl">
          <TabsTrigger value="requests" className="rounded-lg">Requests {requests.length > 0 && <span className="ml-1 rounded-full bg-rose px-1.5 text-[10px] text-rose-foreground">{requests.length}</span>}</TabsTrigger>
          <TabsTrigger value="friends" className="rounded-lg">Friends</TabsTrigger>
          <TabsTrigger value="discover" className="rounded-lg">Discover</TabsTrigger>
        </TabsList>

        <TabsContent value="requests">
          <Card className="border-border/50"><CardContent className="p-4 divide-y divide-border/40">
            {requests.length === 0 && <p className="text-sm text-muted-foreground py-4 text-center">No pending requests</p>}
            {requests.map((r) => r.sender && (
              <PersonRow key={r.id} p={r.sender} action={
                <div className="flex gap-1">
                  <Button size="sm" onClick={() => respond(r.id, "accepted", r.sender_id)} className="rounded-xl">Accept</Button>
                  <Button size="sm" variant="ghost" onClick={() => respond(r.id, "declined", r.sender_id)} className="rounded-xl"><X className="h-4 w-4" /></Button>
                </div>
              } />
            ))}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="friends">
          <Card className="border-border/50"><CardContent className="p-4 divide-y divide-border/40">
            {friends.length === 0 && <p className="text-sm text-muted-foreground py-4 text-center">No friends yet</p>}
            {friends.map((p) => (
              <PersonRow key={p.user_id} p={p} action={
                <Link to={`/messages`}><Button size="sm" variant="outline" className="rounded-xl gap-1"><UserCheck className="h-3 w-3" /> Friend</Button></Link>
              } />
            ))}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="discover">
          <div className="flex gap-2 mb-3">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === "Enter" && doSearch()} placeholder="Search by name or @username" className="rounded-xl" />
            <Button onClick={doSearch} className="rounded-xl"><Search className="h-4 w-4" /></Button>
          </div>
          <Card className="border-border/50"><CardContent className="p-4 divide-y divide-border/40">
            {(results.length ? results : suggestions).map((p) => (
              <PersonRow key={p.user_id} p={p} action={
                <Button size="sm" onClick={() => sendRequest(p.user_id)} className="rounded-xl">Add</Button>
              } />
            ))}
            {!results.length && !suggestions.length && <p className="text-sm text-muted-foreground py-4 text-center">No suggestions</p>}
          </CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Friends;