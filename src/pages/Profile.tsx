import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { UserPlus, UserCheck, MessageSquare, Settings, Camera } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

interface Profile {
  user_id: string;
  display_name: string;
  username: string | null;
  bio: string | null;
  avatar_url: string | null;
}

const Profile = () => {
  const { userId } = useParams<{ userId: string }>();
  const { user } = useAuth();
  const { toast } = useToast();
  const nav = useNavigate();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<any[]>([]);
  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(0);
  const [postCount, setPostCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [friendStatus, setFriendStatus] = useState<"none" | "pending_out" | "pending_in" | "friends">("none");
  const [requestId, setRequestId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editUser, setEditUser] = useState("");
  const [editBio, setEditBio] = useState("");

  const isMe = user?.id === userId;

  useEffect(() => { if (userId) load(); }, [userId, user]);

  const load = async () => {
    const { data: p } = await supabase.from("profiles").select("*").eq("user_id", userId!).maybeSingle();
    if (p) {
      setProfile(p as Profile);
      setEditName((p as any).display_name || "");
      setEditUser((p as any).username || "");
      setEditBio((p as any).bio || "");
    }
    const { data: ps } = await supabase.from("posts").select("*").eq("user_id", userId!).order("created_at", { ascending: false });
    setPosts(ps || []);
    setPostCount(ps?.length || 0);
    const { count: fc } = await supabase.from("follows").select("*", { count: "exact", head: true }).eq("following_id", userId!);
    setFollowers(fc || 0);
    const { count: fg } = await supabase.from("follows").select("*", { count: "exact", head: true }).eq("follower_id", userId!);
    setFollowing(fg || 0);
    if (user && !isMe) {
      const { data: f } = await supabase.from("follows").select("id").eq("follower_id", user.id).eq("following_id", userId!).maybeSingle();
      setIsFollowing(!!f);
      // friendship?
      const a = user.id < userId! ? user.id : userId!;
      const b = user.id < userId! ? userId! : user.id;
      const { data: fr } = await supabase.from("friendships").select("id").eq("user_a", a).eq("user_b", b).maybeSingle();
      if (fr) { setFriendStatus("friends"); return; }
      const { data: req } = await supabase.from("friend_requests").select("*")
        .or(`and(sender_id.eq.${user.id},receiver_id.eq.${userId}),and(sender_id.eq.${userId},receiver_id.eq.${user.id})`)
        .eq("status", "pending").maybeSingle();
      if (req) {
        setRequestId((req as any).id);
        setFriendStatus((req as any).sender_id === user.id ? "pending_out" : "pending_in");
      } else {
        setFriendStatus("none");
        setRequestId(null);
      }
    }
  };

  const toggleFollow = async () => {
    if (!user || !userId) return;
    if (isFollowing) {
      await supabase.from("follows").delete().eq("follower_id", user.id).eq("following_id", userId);
    } else {
      await supabase.from("follows").insert({ follower_id: user.id, following_id: userId } as any);
      await supabase.from("notifications").insert({ user_id: userId, actor_id: user.id, type: "follow", message: "started following you" } as any);
    }
    load();
  };

  const sendFriendRequest = async () => {
    if (!user || !userId) return;
    await supabase.from("friend_requests").insert({ sender_id: user.id, receiver_id: userId } as any);
    await supabase.from("notifications").insert({ user_id: userId, actor_id: user.id, type: "friend_request", message: "sent you a friend request" } as any);
    toast({ title: "Friend request sent" });
    load();
  };

  const cancelRequest = async () => {
    if (!requestId) return;
    await supabase.from("friend_requests").delete().eq("id", requestId);
    load();
  };

  const acceptRequest = async () => {
    if (!requestId || !user || !userId) return;
    await supabase.from("friend_requests").update({ status: "accepted" } as any).eq("id", requestId);
    await supabase.from("notifications").insert({ user_id: userId, actor_id: user.id, type: "friend_accept", message: "accepted your friend request" } as any);
    load();
  };

  const startChat = async () => {
    if (!user || !userId) return;
    const a = user.id < userId ? user.id : userId;
    const b = user.id < userId ? userId : user.id;
    let { data: conv } = await supabase.from("conversations").select("id").eq("user_a", a).eq("user_b", b).maybeSingle();
    if (!conv) {
      const { data: created } = await supabase.from("conversations").insert({ user_a: a, user_b: b } as any).select("id").single();
      conv = created;
    }
    if (conv) nav(`/messages/${conv.id}`);
  };

  const uploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || !user) return;
    const ext = f.name.split(".").pop();
    const path = `${user.id}/avatar-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("serenity-media").upload(path, f);
    if (error) { toast({ title: "Upload failed", variant: "destructive" }); return; }
    const { data: pub } = supabase.storage.from("serenity-media").getPublicUrl(path);
    await supabase.from("profiles").update({ avatar_url: pub.publicUrl } as any).eq("user_id", user.id);
    load();
  };

  const saveProfile = async () => {
    if (!user) return;
    await supabase.from("profiles").update({ display_name: editName, username: editUser || null, bio: editBio } as any).eq("user_id", user.id);
    setEditing(false);
    load();
  };

  if (!profile) return <div className="container mx-auto py-12 text-center text-muted-foreground">Loading…</div>;

  return (
    <div className="container mx-auto max-w-2xl px-4 py-8">
      <Card className="border-border/50 mb-6">
        <CardContent className="p-6">
          <div className="flex items-start gap-6">
            <div className="relative">
              <Avatar className="h-24 w-24">
                <AvatarImage src={profile.avatar_url || undefined} />
                <AvatarFallback className="text-2xl">{(profile.display_name || "?")[0]}</AvatarFallback>
              </Avatar>
              {isMe && (
                <label className="absolute -bottom-1 -right-1 cursor-pointer rounded-full bg-primary p-1.5 text-primary-foreground hover:scale-105 transition">
                  <Camera className="h-3 w-3" />
                  <input type="file" accept="image/*" onChange={uploadAvatar} className="hidden" />
                </label>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-2">
                <h1 className="text-xl font-bold">{profile.display_name || "Unnamed"}</h1>
                {profile.username && <span className="text-muted-foreground">@{profile.username}</span>}
              </div>
              <div className="flex gap-6 mb-3 text-sm">
                <div><strong>{postCount}</strong> <span className="text-muted-foreground">posts</span></div>
                <div><strong>{followers}</strong> <span className="text-muted-foreground">followers</span></div>
                <div><strong>{following}</strong> <span className="text-muted-foreground">following</span></div>
              </div>
              {profile.bio && <p className="text-sm mb-3">{profile.bio}</p>}
              {isMe ? (
                <Button variant="outline" size="sm" className="rounded-xl gap-2" onClick={() => setEditing((v) => !v)}>
                  <Settings className="h-4 w-4" /> Edit profile
                </Button>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={toggleFollow} variant={isFollowing ? "outline" : "default"} className="rounded-xl">
                    {isFollowing ? "Following" : "Follow"}
                  </Button>
                  {friendStatus === "none" && (
                    <Button size="sm" variant="outline" onClick={sendFriendRequest} className="rounded-xl gap-2">
                      <UserPlus className="h-4 w-4" /> Add friend
                    </Button>
                  )}
                  {friendStatus === "pending_out" && (
                    <Button size="sm" variant="outline" onClick={cancelRequest} className="rounded-xl">Cancel request</Button>
                  )}
                  {friendStatus === "pending_in" && (
                    <Button size="sm" onClick={acceptRequest} className="rounded-xl gap-2">
                      <UserCheck className="h-4 w-4" /> Accept
                    </Button>
                  )}
                  {friendStatus === "friends" && (
                    <Button size="sm" variant="outline" disabled className="rounded-xl gap-2">
                      <UserCheck className="h-4 w-4" /> Friends
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={startChat} className="rounded-xl gap-2">
                    <MessageSquare className="h-4 w-4" /> Message
                  </Button>
                </div>
              )}
            </div>
          </div>

          {editing && isMe && (
            <div className="mt-6 space-y-3 border-t border-border/50 pt-4">
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Display name" className="rounded-xl" />
              <Input value={editUser} onChange={(e) => setEditUser(e.target.value)} placeholder="username" className="rounded-xl" />
              <Textarea value={editBio} onChange={(e) => setEditBio(e.target.value)} placeholder="Bio" className="rounded-xl" />
              <Button onClick={saveProfile} className="rounded-xl">Save</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-3 gap-1">
        {posts.map((p) => (
          <Link key={p.id} to="/circle" className="aspect-square bg-muted overflow-hidden">
            {p.image_url ? (
              <img src={p.image_url} alt="" className="w-full h-full object-cover hover:opacity-90" loading="lazy" />
            ) : (
              <div className="w-full h-full p-3 text-xs flex items-center justify-center text-center text-muted-foreground">{p.content?.slice(0, 80)}</div>
            )}
          </Link>
        ))}
      </div>
      {posts.length === 0 && <p className="text-center text-muted-foreground py-12">No posts yet</p>}
    </div>
  );
};

export default Profile;