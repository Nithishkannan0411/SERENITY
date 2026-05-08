import { useState, useEffect } from "react";
import { HandHeart, Plus, Clock, CheckCircle, XCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";

interface Volunteer {
  id: string;
  user_id: string;
  bio: string;
  specialties: string[];
  availability: string;
}

interface SupportRequest {
  id: string;
  requester_id: string;
  volunteer_id: string;
  message: string;
  status: string;
  created_at: string;
}

const specialtyOptions = ["Listening", "Motivation", "Grief Support", "Anxiety", "Mindfulness", "Career", "Relationships"];

const LifeLink = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [volunteers, setVolunteers] = useState<Volunteer[]>([]);
  const [isVolunteer, setIsVolunteer] = useState(false);
  const [myRequests, setMyRequests] = useState<SupportRequest[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<SupportRequest[]>([]);
  const [bio, setBio] = useState("");
  const [availability, setAvailability] = useState("flexible");
  const [selectedSpecialties, setSelectedSpecialties] = useState<string[]>([]);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [requestMsg, setRequestMsg] = useState("");
  const [requestVolunteer, setRequestVolunteer] = useState<string | null>(null);

  useEffect(() => {
    loadVolunteers();
    if (user) {
      checkVolunteerStatus();
      loadMyRequests();
    }
  }, [user]);

  const loadVolunteers = async () => {
    const { data } = await supabase.from("volunteers").select("*");
    if (data) setVolunteers(data as Volunteer[]);
  };

  const checkVolunteerStatus = async () => {
    if (!user) return;
    const { data } = await supabase.from("volunteers").select("*").eq("user_id", user.id).maybeSingle();
    if (data) {
      setIsVolunteer(true);
      loadIncomingRequests(data.id);
    }
  };

  const loadMyRequests = async () => {
    if (!user) return;
    const { data } = await supabase.from("support_requests").select("*").eq("requester_id", user.id).order("created_at", { ascending: false });
    if (data) setMyRequests(data as SupportRequest[]);
  };

  const loadIncomingRequests = async (volunteerId: string) => {
    const { data } = await supabase.from("support_requests").select("*").eq("volunteer_id", volunteerId).order("created_at", { ascending: false });
    if (data) setIncomingRequests(data as SupportRequest[]);
  };

  const registerAsVolunteer = async () => {
    if (!user) return;
    await supabase.from("volunteers").insert({ user_id: user.id, bio, specialties: selectedSpecialties, availability } as any);
    setRegisterOpen(false);
    setIsVolunteer(true);
    loadVolunteers();
    toast({ title: "You're now a volunteer! 💕" });
  };

  const sendRequest = async () => {
    if (!user || !requestVolunteer || !requestMsg.trim()) return;
    await supabase.from("support_requests").insert({ requester_id: user.id, volunteer_id: requestVolunteer, message: requestMsg } as any);
    setRequestVolunteer(null);
    setRequestMsg("");
    loadMyRequests();
    toast({ title: "Request sent! 🌟" });
  };

  const updateRequestStatus = async (requestId: string, status: string) => {
    await supabase.from("support_requests").update({ status } as any).eq("id", requestId);
    checkVolunteerStatus();
    toast({ title: `Request ${status}` });
  };

  if (!user) {
    return (
      <div className="container mx-auto flex flex-col items-center justify-center gap-4 py-24 px-4 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-rose">
          <HandHeart className="h-8 w-8 text-rose-foreground" />
        </div>
        <h1 className="text-3xl font-bold">LifeLink Volunteers</h1>
        <p className="max-w-md text-muted-foreground">Please sign in to browse volunteers or register.</p>
        <Button onClick={() => window.location.href = "/auth"} className="rounded-xl">Sign In</Button>
      </div>
    );
  }

  const statusIcon = (s: string) => {
    if (s === "pending") return <Clock className="h-4 w-4 text-peach-foreground" />;
    if (s === "accepted") return <CheckCircle className="h-4 w-4 text-mint-foreground" />;
    return <XCircle className="h-4 w-4 text-destructive" />;
  };

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">LifeLink Volunteers</h1>
        {!isVolunteer && (
          <Dialog open={registerOpen} onOpenChange={setRegisterOpen}>
            <DialogTrigger asChild>
              <Button className="rounded-xl gap-2"><Plus className="h-4 w-4" /> Become a Volunteer</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Register as Volunteer</DialogTitle></DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Bio</Label>
                  <Textarea value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Tell people about yourself…" />
                </div>
                <div className="space-y-2">
                  <Label>Specialties</Label>
                  <div className="flex flex-wrap gap-2">
                    {specialtyOptions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSelectedSpecialties((prev) =>
                          prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]
                        )}
                        className={`text-xs px-3 py-1.5 rounded-full border transition-all ${
                          selectedSpecialties.includes(s) ? "bg-primary text-primary-foreground border-primary" : "border-border hover:bg-muted"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Availability</Label>
                  <select value={availability} onChange={(e) => setAvailability(e.target.value)} className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm">
                    <option value="flexible">Flexible</option>
                    <option value="weekdays">Weekdays</option>
                    <option value="weekends">Weekends</option>
                    <option value="evenings">Evenings</option>
                  </select>
                </div>
                <Button onClick={registerAsVolunteer} className="w-full rounded-xl">Register</Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <Tabs defaultValue="browse">
        <TabsList className="mb-6">
          <TabsTrigger value="browse">Browse Volunteers</TabsTrigger>
          <TabsTrigger value="my-requests">My Requests</TabsTrigger>
          {isVolunteer && <TabsTrigger value="incoming">Incoming Requests</TabsTrigger>}
        </TabsList>

        <TabsContent value="browse">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {volunteers.filter((v) => v.user_id !== user.id).map((v) => (
              <motion.div key={v.id} whileHover={{ scale: 1.02 }}>
                <Card className="border-border/50">
                  <CardContent className="p-5">
                    <div className="flex items-start gap-3 mb-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-rose text-rose-foreground font-bold">
                        V
                      </div>
                      <div className="flex-1">
                        <p className="text-sm">{v.bio || "Available to help"}</p>
                        <p className="text-xs text-muted-foreground mt-1">📅 {v.availability}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1 mb-3">
                      {v.specialties?.map((s) => (
                        <Badge key={s} variant="secondary" className="text-xs">{s}</Badge>
                      ))}
                    </div>
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button size="sm" className="w-full rounded-xl" onClick={() => setRequestVolunteer(v.id)}>
                          Request Support
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader><DialogTitle>Request Support</DialogTitle></DialogHeader>
                        <div className="space-y-4">
                          <Textarea
                            value={requestMsg}
                            onChange={(e) => setRequestMsg(e.target.value)}
                            placeholder="Describe what kind of support you're looking for…"
                          />
                          <Button onClick={sendRequest} className="w-full rounded-xl gap-2">
                            <Send className="h-4 w-4" /> Send Request
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
            {volunteers.filter((v) => v.user_id !== user.id).length === 0 && (
              <p className="col-span-full text-center text-muted-foreground py-12">No volunteers available yet.</p>
            )}
          </div>
        </TabsContent>

        <TabsContent value="my-requests">
          <div className="space-y-3">
            {myRequests.map((r) => (
              <Card key={r.id} className="border-border/50">
                <CardContent className="p-4 flex items-center gap-3">
                  {statusIcon(r.status)}
                  <div className="flex-1">
                    <p className="text-sm">{r.message}</p>
                    <p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}</p>
                  </div>
                  <Badge variant={r.status === "accepted" ? "default" : "secondary"}>{r.status}</Badge>
                </CardContent>
              </Card>
            ))}
            {myRequests.length === 0 && <p className="text-center text-muted-foreground py-12">No requests yet.</p>}
          </div>
        </TabsContent>

        {isVolunteer && (
          <TabsContent value="incoming">
            <div className="space-y-3">
              {incomingRequests.map((r) => (
                <Card key={r.id} className="border-border/50">
                  <CardContent className="p-4">
                    <p className="text-sm mb-2">{r.message}</p>
                    <p className="text-xs text-muted-foreground mb-3">{new Date(r.created_at).toLocaleDateString()}</p>
                    {r.status === "pending" && (
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => updateRequestStatus(r.id, "accepted")} className="rounded-xl gap-1">
                          <CheckCircle className="h-3 w-3" /> Accept
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => updateRequestStatus(r.id, "declined")} className="rounded-xl gap-1">
                          <XCircle className="h-3 w-3" /> Decline
                        </Button>
                      </div>
                    )}
                    {r.status !== "pending" && <Badge>{r.status}</Badge>}
                  </CardContent>
                </Card>
              ))}
              {incomingRequests.length === 0 && <p className="text-center text-muted-foreground py-12">No incoming requests.</p>}
            </div>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
};

export default LifeLink;
