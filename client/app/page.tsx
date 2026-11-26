import { Landing } from "../components/landing";
import "./landing.css";

export const metadata = {
  title: "Savoir — Be the brand AI recommends",
  description: "Understand how your brand appears in AI answers, what gets cited, and what to improve next.",
  robots: { index: true, follow: true },
  openGraph: {
    title: "Savoir — Be the brand AI recommends",
    description: "Understand how your brand appears in AI answers, what gets cited, and what to improve next.",
    type: "website" as const,
  },
  twitter: {
    card: "summary" as const,
    title: "Savoir — Be the brand AI recommends",
    description: "Understand how your brand appears in AI answers, what gets cited, and what to improve next.",
  },
};

export default function Home() { return <Landing />; }
