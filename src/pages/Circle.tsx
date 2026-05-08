import { useState, useEffect, useRef } from "react";
import { Heart, MessageCircle, Send, Trash2, ImagePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";
import { Input } from "@/components/ui/input";
import { Link } from "react-router-dom";

const FLAGGED_WORDS = ["hate", "kill", "die", "stupid", "idiot", "loser"];

interface Profile {
  user_id: string;
  display_name: string;
  username: string | null;
  avatar_url: string | null;
}

interface Comment {
  id: string;
  user_id: string;
  content: string;
  created_at: string;
  profile?: Profile;
}

interface Post {
  id: string;
  user_id: string;
  content: string;
  image_url: string | null;
  created_at: string;
  likes: number;
  userLiked: boolean;
  comments: Comment[];
  profile?: Profile;
}

const Circle = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [posts, setPosts] = useState<Post[]>([]);
  const [newPost, setNewPost] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [showComments, setShowComments] = useState<Record<string, boolean>>({});
  const [stories, setStories] = useState<Profile[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadPosts();
    loadStories();
  }, [user]);

  const loadStories = async () => {
    const { data } = await supabase.from("profiles").select("user_id, display_name, username, avatar_url").limit(20);
    setStories((data || []) as Profile[]);
  };

  const fetchProfiles = async (ids: string[]): Promise<Record<string, Profile>> => {
    if (!ids.length) return {};
    const { data } = await supabase.from("profiles").select("user_id, display_name, username, avatar_url").in("user_id", ids);
    const map: Record<string, Profile> = {};
    (data || []).forEach((p: any) => { map[p.user_id] = p; });
    return map;
  };

  const loadPosts = async () => {
    const { data: postsData } = await supabase.from("posts").select("*").order("created_at", { ascending: false }).limit(50);
    if (!postsData) return;
    const userIds = Array.from(new Set(postsData.map((p: any) => p.user_id)));
    const profileMap = await fetchProfiles(userIds);

    const enriched: Post[] = [];
    for (const p of postsData as any[]) {
      const { count: likeCount } = await supabase.from("post_likes").select("*", { count: "exact", head: true }).eq("post_id", p.id);
      let userLiked = false;
      if (user) {
        const { data: like } = await supabase.from("post_likes").select("id").eq("post_id", p.id).eq("user_id", user.id).maybeSingle();
        userLiked = !!like;
      }
      const { data: comments } = await supabase.from("post_comments").select("*").eq("post_id", p.id).order("created_at");
      const cIds = Array.from(new Set((comments || []).map((c: any) => c.user_id)));
      const cProfiles = await fetchProfiles(cIds);
      enriched.push({
        id: p.id, user_id: p.user_id, content: p.content, image_url: p.image_url, created_at: p.created_at,
        likes: likeCount || 0, userLiked,
        comments: (comments || []).map((c: any) => ({ ...c, profile: cProfiles[c.user_id] })),
        profile: profileMap[p.user_id],
      });
    }
    setPosts(enriched);
  };

  const containsFlaggedWords = (text: string) => {
    const lower = text.toLowerCase();
    return FLAGGED_WORDS.some((w) => lower.includes(w));
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setImageFile(f);
    setImagePreview(URL.createObjectURL(f));
  };

  const clearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const createPost = async () => {
    if (!user || (!newPost.trim() && !imageFile)) return;
    if (newPost && containsFlaggedWords(newPost)) {
      toast({ title: "Content blocked", description: "Your post contains inappropriate language.", variant: "destructive" });
      return;
    }
    setUploading(true);
    let image_url: string | null = null;
    if (imageFile) {
      const ext = imageFile.name.split(".").pop();
      const path = `${user.id}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("serenity-media").upload(path, imageFile);
      if (upErr) {
        toast({ title: "Upload failed", description: upErr.message, variant: "destructive" });
        setUploading(false);
        return;
      }
      const { data: pub } = supabase.storage.from("serenity-media").getPublicUrl(path);
      image_url = pub.publicUrl;
    }
    await supabase.from("posts").insert({ user_id: user.id, content: newPost, image_url } as any);
    setNewPost("");
    clearImage();
    setUploading(false);
    loadPosts();
    toast({ title: "Posted! 🌟" });
  };

  const toggleLike = async (post: Post) => {
    if (!user) return;
    if (post.userLiked) {
      await supabase.from("post_likes").delete().eq("post_id", post.id).eq("user_id", user.id);
    } else {
      await supabase.from("post_likes").insert({ post_id: post.id, user_id: user.id } as any);
      if (post.user_id !== user.id) {
        await supabase.from("notifications").insert({ user_id: post.user_id, actor_id: user.id, type: "like", entity_id: post.id, message: "liked your post" } as any);
      }
    }
    loadPosts();
  };

  const addComment = async (post: Post) => {
    if (!user || !commentInputs[post.id]?.trim()) return;
    const text = commentInputs[post.id];
    if (containsFlaggedWords(text)) {
      toast({ title: "Content blocked", description: "Your comment contains inappropriate language.", variant: "destructive" });
      return;
    }
    await supabase.from("post_comments").insert({ post_id: post.id, user_id: user.id, content: text } as any);
    if (post.user_id !== user.id) {
      await supabase.from("notifications").insert({ user_id: post.user_id, actor_id: user.id, type: "comment", entity_id: post.id, message: "commented on your post" } as any);
    }
    setCommentInputs((prev) => ({ ...prev, [post.id]: "" }));
    loadPosts();
  };

  const deletePost = async (postId: string) => {
    await supabase.from("posts").delete().eq("id", postId);
    loadPosts();
  };

  if (!user) {
    return (
      <div className="container mx-auto flex flex-col items-center justify-center gap-4 py-24 px-4 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sky">
          <MessageCircle className="h-8 w-8 text-sky-foreground" />
        </div>
        <h1 className="text-3xl font-bold">Circle</h1>
        <p className="max-w-md text-muted-foreground">Please sign in to share, follow, and chat.</p>
        <Button onClick={() => window.location.href = "/auth"} className="rounded-xl">Sign In</Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-xl px-4 py-6">
      {/* Stories bar */}
      <div className="mb-4 -mx-4 px-4 overflow-x-auto">
        <div className="flex gap-3 pb-2">
          {stories.map((s) => (
            <Link to={`/profile/${s.user_id}`} key={s.user_id} className="flex flex-col items-center gap-1 shrink-0 w-16">
              <div className="rounded-full p-[2px] bg-gradient-to-tr from-rose via-peach to-primary">
                <Avatar className="h-14 w-14 border-2 border-background">
                  <AvatarImage src={s.avatar_url || undefined} />
                  <AvatarFallback>{(s.display_name || "?")[0]}</AvatarFallback>
                </Avatar>
              </div>
              <span className="text-[10px] truncate w-full text-center text-muted-foreground">
                {s.username || s.display_name || "user"}
              </span>
            </Link>
          ))}
        </div>
      </div>

      {/* Composer */}
      <Card className="mb-6 border-border/50">
        <CardContent className="p-4">
          <Textarea
            value={newPost}
            onChange={(e) => setNewPost(e.target.value)}
            placeholder="Share a thought, achievement, or moment…"
            className="rounded-xl mb-3"
            maxLength={500}
          />
          {imagePreview && (
            <div className="relative mb-3 rounded-xl overflow-hidden">
              <img src={imagePreview} alt="preview" className="w-full max-h-80 object-cover" />
              <button onClick={clearImage} className="absolute top-2 right-2 rounded-full bg-background/80 p-1 hover:bg-background">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          <div className="flex items-center justify-between">
            <input ref={fileRef} type="file" accept="image/*" onChange={handleImagePick} className="hidden" />
            <Button variant="ghost" size="sm" onClick={() => fileRef.current?.click()} className="rounded-xl gap-2 text-muted-foreground">
              <ImagePlus className="h-4 w-4" /> Photo
            </Button>
            <Button onClick={createPost} disabled={uploading} className="rounded-xl gap-2">
              <Send className="h-4 w-4" /> {uploading ? "Posting…" : "Post"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Feed */}
      <div className="space-y-4">
        {posts.map((post) => (
          <motion.div key={post.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <Card className="border-border/50 overflow-hidden">
              <CardContent className="p-0">
                {/* Header */}
                <div className="flex items-center gap-3 p-3">
                  <Link to={`/profile/${post.user_id}`}>
                    <Avatar className="h-9 w-9">
                      <AvatarImage src={post.profile?.avatar_url || undefined} />
                      <AvatarFallback>{(post.profile?.display_name || "?")[0]}</AvatarFallback>
                    </Avatar>
                  </Link>
                  <div className="flex-1 min-w-0">
                    <Link to={`/profile/${post.user_id}`} className="text-sm font-semibold hover:underline">
                      {post.profile?.username || post.profile?.display_name || "user"}
                    </Link>
                    <p className="text-xs text-muted-foreground">{new Date(post.created_at).toLocaleDateString()}</p>
                  </div>
                  {post.user_id === user.id && (
                    <button onClick={() => deletePost(post.id)} className="text-muted-foreground hover:text-destructive">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Image */}
                {post.image_url && (
                  <img src={post.image_url} alt="" className="w-full max-h-[500px] object-cover" loading="lazy" />
                )}

                {/* Actions */}
                <div className="p-3 space-y-2">
                  <div className="flex items-center gap-4 text-muted-foreground">
                    <button
                      onClick={() => toggleLike(post)}
                      className={`transition-colors ${post.userLiked ? "text-rose" : "hover:text-rose"}`}
                    >
                      <Heart className={`h-6 w-6 ${post.userLiked ? "fill-current" : ""}`} />
                    </button>
                    <button
                      onClick={() => setShowComments((prev) => ({ ...prev, [post.id]: !prev[post.id] }))}
                      className="hover:text-primary"
                    >
                      <MessageCircle className="h-6 w-6" />
                    </button>
                  </div>
                  <p className="text-sm font-semibold">{post.likes} {post.likes === 1 ? "like" : "likes"}</p>
                  {post.content && (
                    <p className="text-sm">
                      <Link to={`/profile/${post.user_id}`} className="font-semibold mr-2 hover:underline">
                        {post.profile?.username || post.profile?.display_name}
                      </Link>
                      {post.content}
                    </p>
                  )}
                  {post.comments.length > 0 && !showComments[post.id] && (
                    <button onClick={() => setShowComments((prev) => ({ ...prev, [post.id]: true }))} className="text-xs text-muted-foreground">
                      View all {post.comments.length} comments
                    </button>
                  )}

                  {showComments[post.id] && (
                    <div className="space-y-2 border-t border-border/50 pt-3">
                      {post.comments.map((c) => (
                        <div key={c.id} className="text-sm flex gap-2">
                          <Link to={`/profile/${c.user_id}`} className="font-semibold hover:underline">
                            {c.profile?.username || c.profile?.display_name || "user"}
                          </Link>
                          <span className="flex-1">{c.content}</span>
                        </div>
                      ))}
                      <div className="flex gap-2 pt-1">
                        <Input
                          value={commentInputs[post.id] || ""}
                          onChange={(e) => setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))}
                          onKeyDown={(e) => e.key === "Enter" && addComment(post)}
                          placeholder="Add a comment…"
                          className="rounded-xl text-sm"
                        />
                        <Button size="sm" onClick={() => addComment(post)} className="rounded-xl">
                          <Send className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
        {posts.length === 0 && (
          <p className="text-center text-muted-foreground py-12">No posts yet. Be the first to share!</p>
        )}
      </div>
    </div>
  );
};

export default Circle;