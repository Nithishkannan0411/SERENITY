import { Link } from "react-router-dom";
import { Users, MessageCircle, Gamepad2, HandHeart, Sparkles, LogIn } from "lucide-react";
import { motion } from "framer-motion";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";

const modules = [
  { to: "/healing-circles", label: "Healing Circles", description: "Join safe group discussions", icon: Users, color: "bg-mint", textColor: "text-mint-foreground" },
  { to: "/circle", label: "Circle", description: "Share, follow & message friends", icon: MessageCircle, color: "bg-sky", textColor: "text-sky-foreground" },
  { to: "/mindplay", label: "MindPlay Arena", description: "Cooperative puzzle games", icon: Gamepad2, color: "bg-peach", textColor: "text-peach-foreground" },
  { to: "/lifelink", label: "LifeLink", description: "Volunteer companionship", icon: HandHeart, color: "bg-rose", textColor: "text-rose-foreground" },
];

const container = { hidden: {}, show: { transition: { staggerChildren: 0.1 } } };
const item = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: "easeOut" as const } } };

const Index = () => {
  const { user } = useAuth();

  return (
    <div className="flex flex-col">
      <section className="gradient-hero py-20 md:py-32 px-4">
        <div className="container mx-auto text-center max-w-2xl">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-2 text-sm font-medium text-primary">
              <Sparkles className="h-4 w-4" />
              Your wellbeing community
            </div>
            <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight mb-4">
              Welcome to{" "}
              <span className="bg-gradient-to-r from-primary to-[hsl(200,70%,60%)] bg-clip-text text-transparent">Serenity</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-lg mx-auto mb-6">
              A calm, safe space to connect, share, play, and find support — together.
            </p>
            {!user && (
              <Link to="/auth">
                <Button size="lg" className="rounded-xl gap-2">
                  <LogIn className="h-5 w-5" /> Get Started
                </Button>
              </Link>
            )}
          </motion.div>
        </div>
      </section>

      <section className="container mx-auto px-4 -mt-8 pb-16">
        <motion.div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" variants={container} initial="hidden" animate="show">
          {modules.map(({ to, label, description, icon: Icon, color, textColor }) => (
            <motion.div key={to} variants={item}>
              <Link to={to} className="group flex flex-col items-start gap-4 rounded-2xl bg-card p-6 shadow-sm border border-border/50 transition-all hover:shadow-md hover:-translate-y-1">
                <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${color}`}>
                  <Icon className={`h-6 w-6 ${textColor}`} />
                </div>
                <div>
                  <h3 className="font-bold text-lg">{label}</h3>
                  <p className="text-sm text-muted-foreground">{description}</p>
                </div>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      </section>
    </div>
  );
};

export default Index;
