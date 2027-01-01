import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;

export type Collection = {
  id: string;
  owner_id: string;
  title: string;
  platform: string;
  category: string;
  public_username: string | null;
  description: string;
  thumbnail_url: string | null;
  screenshot_path: string | null;
  website_url: string | null;
  visibility: "public" | "private";
  created_at: string;
  updated_at: string;
};

export type Category = { id: string; name: string; group_name: string };
export type Profile = { id: string; display_name: string; role: "user" | "owner" };

export const DEFAULT_CATEGORIES = [
  ["Facebook", "Social Media"], ["Instagram", "Social Media"], ["TikTok", "Social Media"],
  ["Snapchat", "Social Media"], ["X / Twitter", "Social Media"], ["Threads", "Social Media"],
  ["Pinterest", "Social Media"], ["Discord", "Social Media"], ["Free Fire", "Gaming"],
  ["PUBG Mobile", "Gaming"], ["Roblox", "Gaming"], ["Minecraft", "Gaming"], ["Steam", "Gaming"],
  ["Other Games", "Gaming"], ["Gmail", "Email"], ["Outlook", "Email"], ["Yahoo", "Email"],
  ["Other Email", "Email"], ["Netflix", "Streaming"], ["Spotify", "Streaming"],
  ["YouTube", "Streaming"], ["Other Streaming Services", "Streaming"],
  ["Personal Websites", "Websites"], ["Online Services", "Websites"], ["Custom Websites", "Websites"],
] as const;
