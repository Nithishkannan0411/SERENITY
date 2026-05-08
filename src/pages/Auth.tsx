import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";
import { Heart, Sparkles, Shield, Compass, Moon } from "lucide-react";

const personalities = [
  { value: "calm_listener", label: "Calm Listener", icon: Moon, description: "Peaceful and attentive", color: "bg-lavender" },
  { value: "supportive_friend", label: "Supportive Friend", icon: Heart, description: "Warm and encouraging", color: "bg-rose" },
  { value: "motivating_guide", label: "Motivating Guide", icon: Sparkles, description: "Energizing and uplifting", color: "bg-peach" },
  { value: "practical_advisor", label: "Practical Advisor", icon: Compass, description: "Clear and actionable", color: "bg-sky" },
  { value: "quiet_companion", label: "Quiet Companion", icon: Shield, description: "Gentle and present", color: "bg-mint" },
];

const Auth = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [personality, setPersonality] = useState("calm_listener");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast({ title: "Welcome back! 🌸" });
        navigate("/");
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { display_name: displayName, companion_personality: personality },
          },
        });
        if (error) throw error;
        toast({ title: "Check your email to confirm your account! 💌" });
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center gradient-hero px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        <Card className="border-border/50 shadow-lg">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground text-xl font-bold">
              M
            </div>
            <CardTitle className="text-2xl">{isLogin ? "Welcome Back" : "Join MindBridge"}</CardTitle>
            <CardDescription>
              {isLogin ? "Sign in to your account" : "Create your account and choose your companion"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {!isLogin && (
                <div className="space-y-2">
                  <Label htmlFor="name">Display Name</Label>
                  <Input
                    id="name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                    required={!isLogin}
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                />
              </div>

              {!isLogin && (
                <div className="space-y-3">
                  <Label>Choose Your Companion Personality</Label>
                  <RadioGroup value={personality} onValueChange={setPersonality} className="grid grid-cols-1 gap-2">
                    {personalities.map((p) => {
                      const Icon = p.icon;
                      return (
                        <label
                          key={p.value}
                          className={`flex items-center gap-3 rounded-xl border p-3 cursor-pointer transition-all ${
                            personality === p.value
                              ? "border-primary bg-primary/5 shadow-sm"
                              : "border-border/50 hover:bg-muted/50"
                          }`}
                        >
                          <RadioGroupItem value={p.value} className="sr-only" />
                          <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${p.color}`}>
                            <Icon className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="font-medium text-sm">{p.label}</div>
                            <div className="text-xs text-muted-foreground">{p.description}</div>
                          </div>
                        </label>
                      );
                    })}
                  </RadioGroup>
                </div>
              )}

              <Button type="submit" className="w-full rounded-xl" disabled={submitting}>
                {submitting ? "Please wait..." : isLogin ? "Sign In" : "Create Account"}
              </Button>
            </form>

            <div className="mt-4 text-center text-sm">
              <button
                type="button"
                className="text-primary hover:underline"
                onClick={() => setIsLogin(!isLogin)}
              >
                {isLogin ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
              </button>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
};

export default Auth;
