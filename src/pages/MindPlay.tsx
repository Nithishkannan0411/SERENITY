import { useState, useEffect, useCallback } from "react";
import { Gamepad2, Plus, Users, Send, Trophy, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";

// Cooperative memory matching game - players take turns to match pairs
const EMOJIS = ["🌸", "🌿", "🦋", "🌙", "⭐", "🌊", "🎵", "💜"];
const generateBoard = () => {
  const pairs = [...EMOJIS, ...EMOJIS];
  return pairs.sort(() => Math.random() - 0.5).map((emoji, i) => ({ id: i, emoji, flipped: false, matched: false }));
};

interface GameRoom {
  id: string;
  name: string;
  host_id: string;
  status: string;
  max_players: number;
  game_data: any;
}

interface GameCard {
  id: number;
  emoji: string;
  flipped: boolean;
  matched: boolean;
}

const MindPlay = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [rooms, setRooms] = useState<GameRoom[]>([]);
  const [activeRoom, setActiveRoom] = useState<GameRoom | null>(null);
  const [playerCount, setPlayerCount] = useState<Record<string, number>>({});
  const [board, setBoard] = useState<GameCard[]>(generateBoard());
  const [flippedCards, setFlippedCards] = useState<number[]>([]);
  const [score, setScore] = useState(0);
  const [matches, setMatches] = useState(0);
  const [chatMessages, setChatMessages] = useState<{ content: string; user_id: string }[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [newRoomName, setNewRoomName] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isJoined, setIsJoined] = useState(false);

  useEffect(() => {
    loadRooms();
  }, []);

  useEffect(() => {
    if (!activeRoom) return;
    checkJoined(activeRoom.id);
    loadChat(activeRoom.id);

    const channel = supabase
      .channel(`game-${activeRoom.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "game_chat", filter: `room_id=eq.${activeRoom.id}` }, (payload) => {
        setChatMessages((prev) => [...prev, payload.new as any]);
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [activeRoom?.id]);

  const loadRooms = async () => {
    const { data } = await supabase.from("game_rooms").select("*").order("created_at", { ascending: false });
    if (data) {
      setRooms(data as GameRoom[]);
      const counts: Record<string, number> = {};
      for (const r of data) {
        const { count } = await supabase.from("game_players").select("*", { count: "exact", head: true }).eq("room_id", r.id);
        counts[r.id] = count || 0;
      }
      setPlayerCount(counts);
    }
  };

  const checkJoined = async (roomId: string) => {
    if (!user) return;
    const { data } = await supabase.from("game_players").select("id").eq("room_id", roomId).eq("user_id", user.id).maybeSingle();
    setIsJoined(!!data);
  };

  const loadChat = async (roomId: string) => {
    const { data } = await supabase.from("game_chat").select("content, user_id").eq("room_id", roomId).order("created_at");
    if (data) setChatMessages(data);
  };

  const createRoom = async () => {
    if (!user || !newRoomName.trim()) return;
    const { data } = await supabase.from("game_rooms").insert({ host_id: user.id, name: newRoomName } as any).select().single();
    if (data) {
      await supabase.from("game_players").insert({ room_id: data.id, user_id: user.id } as any);
      setDialogOpen(false);
      setNewRoomName("");
      loadRooms();
      toast({ title: "Room created! 🎮" });
    }
  };

  const joinRoom = async (room: GameRoom) => {
    if (!user) return;
    await supabase.from("game_players").insert({ room_id: room.id, user_id: user.id } as any);
    setActiveRoom(room);
    setIsJoined(true);
    setBoard(generateBoard());
    setScore(0);
    setMatches(0);
    toast({ title: "Joined game room! 🎲" });
  };

  const flipCard = useCallback((cardId: number) => {
    if (flippedCards.length >= 2) return;
    const card = board[cardId];
    if (card.flipped || card.matched) return;

    const newBoard = [...board];
    newBoard[cardId] = { ...card, flipped: true };
    setBoard(newBoard);

    const newFlipped = [...flippedCards, cardId];
    setFlippedCards(newFlipped);

    if (newFlipped.length === 2) {
      const [first, second] = newFlipped;
      if (newBoard[first].emoji === newBoard[second].emoji) {
        // Match!
        setTimeout(() => {
          const matchedBoard = [...newBoard];
          matchedBoard[first] = { ...matchedBoard[first], matched: true };
          matchedBoard[second] = { ...matchedBoard[second], matched: true };
          setBoard(matchedBoard);
          setFlippedCards([]);
          setScore((s) => s + 10);
          setMatches((m) => {
            const newM = m + 1;
            if (newM === EMOJIS.length) {
              toast({ title: "🎉 All pairs matched! Amazing teamwork!" });
            }
            return newM;
          });
        }, 500);
      } else {
        // No match
        setTimeout(() => {
          const resetBoard = [...newBoard];
          resetBoard[first] = { ...resetBoard[first], flipped: false };
          resetBoard[second] = { ...resetBoard[second], flipped: false };
          setBoard(resetBoard);
          setFlippedCards([]);
        }, 1000);
      }
    }
  }, [board, flippedCards]);

  const resetGame = () => {
    setBoard(generateBoard());
    setScore(0);
    setMatches(0);
    setFlippedCards([]);
  };

  const sendChat = async () => {
    if (!chatInput.trim() || !user || !activeRoom) return;
    await supabase.from("game_chat").insert({ room_id: activeRoom.id, user_id: user.id, content: chatInput } as any);
    setChatInput("");
  };

  if (!user) {
    return (
      <div className="container mx-auto flex flex-col items-center justify-center gap-4 py-24 px-4 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-peach">
          <Gamepad2 className="h-8 w-8 text-peach-foreground" />
        </div>
        <h1 className="text-3xl font-bold">MindPlay Arena</h1>
        <p className="max-w-md text-muted-foreground">Please sign in to play.</p>
        <Button onClick={() => window.location.href = "/auth"} className="rounded-xl">Sign In</Button>
      </div>
    );
  }

  if (activeRoom && isJoined) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">{activeRoom.name}</h1>
            <p className="text-sm text-muted-foreground">Memory Match · Score: {score} · Matches: {matches}/{EMOJIS.length}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={resetGame} className="rounded-xl gap-1">
              <RotateCcw className="h-3 w-3" /> Reset
            </Button>
            <Button variant="outline" size="sm" onClick={() => { setActiveRoom(null); setIsJoined(false); }} className="rounded-xl">
              Leave
            </Button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Game Board */}
          <div className="lg:col-span-2">
            <div className="grid grid-cols-4 gap-3">
              {board.map((card) => (
                <motion.button
                  key={card.id}
                  onClick={() => flipCard(card.id)}
                  className={`aspect-square rounded-2xl text-3xl flex items-center justify-center transition-all ${
                    card.matched
                      ? "bg-mint/50 border-2 border-mint"
                      : card.flipped
                      ? "bg-lavender border-2 border-primary"
                      : "bg-muted hover:bg-muted/80 border-2 border-border/50"
                  }`}
                  whileHover={!card.flipped && !card.matched ? { scale: 1.05 } : {}}
                  whileTap={{ scale: 0.95 }}
                >
                  {card.flipped || card.matched ? card.emoji : "?"}
                </motion.button>
              ))}
            </div>
          </div>

          {/* Chat */}
          <Card className="border-border/50">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Game Chat</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-48 overflow-y-auto space-y-1 mb-2">
                {chatMessages.map((msg, i) => (
                  <div key={i} className={`text-xs rounded-xl px-2 py-1 ${msg.user_id === user.id ? "bg-primary/10 text-right" : "bg-muted/50"}`}>
                    {msg.content}
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <Input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && sendChat()}
                  placeholder="Chat…"
                  className="rounded-xl text-sm h-8"
                />
                <Button size="sm" onClick={sendChat} className="rounded-xl h-8 w-8 p-0">
                  <Send className="h-3 w-3" />
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">MindPlay Arena</h1>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button className="rounded-xl gap-2"><Plus className="h-4 w-4" /> Create Room</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Create Game Room</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Room Name</Label>
                <Input value={newRoomName} onChange={(e) => setNewRoomName(e.target.value)} placeholder="My chill room" />
              </div>
              <Button onClick={createRoom} className="w-full rounded-xl">Create Room</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rooms.map((room) => (
          <motion.div key={room.id} whileHover={{ scale: 1.02 }}>
            <Card className="border-border/50 cursor-pointer hover:shadow-md transition-all" onClick={() => joinRoom(room)}>
              <CardContent className="p-5">
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-peach">
                    <Gamepad2 className="h-5 w-5 text-peach-foreground" />
                  </div>
                  <div>
                    <h3 className="font-semibold">{room.name}</h3>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Users className="h-3 w-3" /> {playerCount[room.id] || 0}/{room.max_players}
                    </p>
                  </div>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full ${room.status === "waiting" ? "bg-mint text-mint-foreground" : "bg-peach text-peach-foreground"}`}>
                  {room.status}
                </span>
              </CardContent>
            </Card>
          </motion.div>
        ))}
        {rooms.length === 0 && (
          <p className="col-span-full text-center text-muted-foreground py-12">No game rooms yet. Create one!</p>
        )}
      </div>
    </div>
  );
};

export default MindPlay;
