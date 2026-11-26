import Link from "next/link";
import { WebsiteUpdates } from "../../components/website-updates";

export const metadata = { title: "Updates | Savoir", description: "The latest news and ideas from Savoir." };

export default function UpdatesPage() {
  return <main><div style={{ maxWidth: 1200, margin: "auto", padding: "1.5rem" }}><Link href="/">← Back to Savoir</Link></div><WebsiteUpdates full /></main>;
}
