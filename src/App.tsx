import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownWideNarrow, ArrowLeft, ArrowUpRight, Check, ChevronDown, CircleHelp, Eye, EyeOff,
  FileUp, Filter, Grid2X2, KeyRound, LayoutDashboard, List, LoaderCircle, LockKeyhole,
  LogOut, Plus, Search, Settings, ShieldCheck, Sparkles, Trash2, Upload, UserRound,
  X, Image as ImageIcon, Heart, Pencil, Globe2, Copy, SlidersHorizontal,
} from "lucide-react";
import {
  Category, Collection, DEFAULT_CATEGORIES, Profile, supabase,
} from "./lib";

type Page = "welcome" | "explore" | "dashboard" | "collection" | "upload" | "settings" | "admin";
type Draft = {
  title: string; platform: string; category: string; public_username: string; description: string;
  website_url: string; visibility: "public" | "private"; username: string; password: string;
};
const emptyDraft: Draft = {
  title: "", platform: "", category: "Instagram", public_username: "", description: "",
  website_url: "", visibility: "private", username: "", password: "",
};
const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const errorText = (error: unknown) => error instanceof Error ? error.message : "Something went wrong.";
const encodeBase64 = (bytes: Uint8Array) => {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
};
const decodeBase64 = (value: string) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
const deriveBackupKey = async (passphrase: string, salt: Uint8Array) => {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
};
const dateLabel = (value: string) => new Date(value).toLocaleDateString(undefined, {
  month: "short", day: "numeric", year: "numeric",
});

function GlassKey({ small = false }: { small?: boolean }) {
  return <div className={`key-stage${small ? " key-stage-small" : ""}`} aria-hidden="true">
    <div className="key-orbit orbit-one" /><div className="key-orbit orbit-two" />
    <svg className="glass-key" viewBox="0 0 310 310" fill="none">
      <defs>
        <linearGradient id="keyMetal" x1="52" y1="50" x2="263" y2="268" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fff" stopOpacity=".94" /><stop offset=".25" stopColor="#C5CED8" stopOpacity=".32" />
          <stop offset=".48" stopColor="#fff" stopOpacity=".8" /><stop offset=".72" stopColor="#8996A4" stopOpacity=".3" />
          <stop offset="1" stopColor="#fff" stopOpacity=".9" />
        </linearGradient>
        <linearGradient id="keyEdge" x1="62" y1="31" x2="263" y2="279" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fff" stopOpacity=".85" /><stop offset=".5" stopColor="#A8B5C4" stopOpacity=".22" />
          <stop offset="1" stopColor="#fff" stopOpacity=".68" />
        </linearGradient>
        <filter id="keyShadow" x="14" y="12" width="282" height="286" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>
      <path d="M92 75a50 50 0 1 0 70.7 70.7 50 50 0 0 0-70.7-70.7Zm19.8 26.4a15 15 0 1 1 0 21.2 15 15 0 0 1 0-21.2Z" fill="#dbe4ee" opacity=".22" filter="url(#keyShadow)" />
      <path d="M98.2 66.5a48 48 0 1 0 67.9 67.9 48 48 0 0 0-67.9-67.9Zm20.5 26.6a16.2 16.2 0 1 1 0 22.9 16.2 16.2 0 0 1 0-22.9Z" fill="url(#keyMetal)" fillRule="evenodd" />
      <path d="m151.6 135.2 89.2 89.2-15.4 15.4-16.2-16.2-14.4 14.4-15.4-15.4 14.4-14.4-14.3-14.3-14.4 14.4-15.4-15.4 14.4-14.4-26.1-26.1" fill="url(#keyMetal)" />
      <path d="M98.2 66.5a48 48 0 1 0 67.9 67.9 48 48 0 0 0-67.9-67.9Zm20.5 26.6a16.2 16.2 0 1 1 0 22.9 16.2 16.2 0 0 1 0-22.9Z" stroke="url(#keyEdge)" strokeWidth="2.2" fillRule="evenodd" />
      <path d="m151.6 135.2 89.2 89.2-15.4 15.4-16.2-16.2-14.4 14.4-15.4-15.4 14.4-14.4-14.3-14.3-14.4 14.4-15.4-15.4 14.4-14.4-26.1-26.1" stroke="url(#keyEdge)" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M95 75c-18 17-17 42-4 55M101 70c9-7 20-10 30-10" stroke="white" strokeOpacity=".78" strokeWidth="3" strokeLinecap="round" />
      <path d="m178 169 53 53" stroke="white" strokeOpacity=".58" strokeWidth="2" strokeLinecap="round" />
    </svg>
    <div className="key-floor" />
  </div>;
}

function Brand({ onClick }: { onClick?: () => void }) {
  return <button className="brand" onClick={onClick} aria-label="Pranto Key Store home">
    <span className="brand-mark"><KeyRound size={17} strokeWidth={1.7} /></span>
    <span>PRANTO <b>KEY STORE</b></span>
  </button>;
}

function App() {
  const [page, setPage] = useState<Page>("welcome");
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [publicItems, setPublicItems] = useState<Collection[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("Saving changes…");
  const [notice, setNotice] = useState("");
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [showAuth, setShowAuth] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("All categories");
  const [filterPlatform, setFilterPlatform] = useState("All platforms");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [selected, setSelected] = useState<Collection | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editing, setEditing] = useState<Collection | null>(null);
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [screenFile, setScreenFile] = useState<File | null>(null);
  const [thumbPreview, setThumbPreview] = useState("");
  const [screenPreview, setScreenPreview] = useState("");
  const [clearThumbnail, setClearThumbnail] = useState(false);
  const [clearScreenshot, setClearScreenshot] = useState(false);
  const [collectionTab, setCollectionTab] = useState<"all" | "public" | "private" | "favorites">("all");
  const [categoryName, setCategoryName] = useState("");
  const [categoryGroup, setCategoryGroup] = useState("Custom");
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("pranto-favorites") || "[]") as string[]; }
    catch { return []; }
  });
  const [lightTheme, setLightTheme] = useState(() => localStorage.getItem("pranto-theme") === "light");
  const [motion, setMotion] = useState(() => localStorage.getItem("pranto-motion") !== "off");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [detailCredentials, setDetailCredentials] = useState<{ username: string; password: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isOwner = profile?.role === "owner";
  const filteredPublic = useMemo(() => publicItems.filter((item) => {
    const text = `${item.title} ${item.platform} ${item.category} ${item.public_username ?? ""} ${item.description}`.toLowerCase();
    return text.includes(search.toLowerCase())
      && (filterCategory === "All categories" || item.category === filterCategory)
      && (filterPlatform === "All platforms" || item.platform === filterPlatform);
  }).sort((a, b) => sortOrder === "newest"
    ? new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    : new Date(a.created_at).getTime() - new Date(b.created_at).getTime()), [publicItems, search, filterCategory, filterPlatform, sortOrder]);

  const toast = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3800);
  };

  const loadPublic = useCallback(async () => {
    if (!supabase) { setPublicItems([]); return; }
    const { data, error } = await supabase.from("public_collections").select("*").order("created_at", { ascending: false });
    if (error) { toast(error.message); return; }
    setPublicItems((data ?? []) as Collection[]);
  }, []);

  const loadOwnerData = useCallback(async (uid: string) => {
    if (!supabase) return;
    setLoading(true);
    const [profileResult, collectionResult, categoryResult] = await Promise.all([
      supabase.from("profiles").select("id,display_name,role").eq("id", uid).single(),
      supabase.from("collections").select("*").eq("owner_id", uid).order("updated_at", { ascending: false }),
      supabase.from("categories").select("id,name,group_name").eq("owner_id", uid).order("group_name").order("name"),
    ]);
    setLoading(false);
    if (profileResult.error) { toast(profileResult.error.message); return; }
    setProfile(profileResult.data as Profile);
    setDisplayName(profileResult.data.display_name);
    if (profileResult.data.role !== "owner") {
      setCollections([]);
      setCategories([]);
      return;
    }
    if (collectionResult.error) toast(collectionResult.error.message);
    else setCollections((collectionResult.data ?? []) as Collection[]);
    if (categoryResult.error) toast(categoryResult.error.message);
    else {
      let loaded = (categoryResult.data ?? []) as Category[];
      if (!loaded.length) {
        const seed = DEFAULT_CATEGORIES.map(([name, group_name]) => ({ owner_id: uid, name, group_name }));
        const { data, error } = await supabase.from("categories").insert(seed).select("id,name,group_name");
        if (error) toast(error.message);
        else loaded = (data ?? []) as Category[];
      }
      setCategories(loaded);
    }
  }, []);

  useEffect(() => {
    void loadPublic();
    if (!supabase) return;
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const session = data.session;
      if (session?.user) {
        setUserId(session.user.id);
        setEmail(session.user.email ?? "");
        setPage("dashboard");
        void loadOwnerData(session.user.id);
      }
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUserId(session.user.id);
        setEmail(session.user.email ?? "");
        void loadOwnerData(session.user.id);
      } else {
        setUserId(null);
        setProfile(null);
        setCollections([]);
      }
    });
    return () => { active = false; subscription.subscription.unsubscribe(); };
  }, [loadOwnerData, loadPublic]);

  const refresh = async () => {
    if (userId) await loadOwnerData(userId);
    await loadPublic();
  };

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) { toast("Add your Supabase URL and anon key to .env.local to enable secure sign-in."); return; }
    setBusy(true);
    const result = authMode === "signin"
      ? await supabase.auth.signInWithPassword({ email: authEmail, password: authPassword })
      : await supabase.auth.signUp({ email: authEmail, password: authPassword, options: { data: { display_name: authEmail.split("@")[0] } } });
    setBusy(false);
    if (result.error) { toast(result.error.message); return; }
    if (authMode === "signup" && !result.data.session) {
      toast("Check your email to confirm your new account, then sign in.");
      setAuthMode("signin");
    } else {
      setShowAuth(false);
      setPage("dashboard");
      toast(authMode === "signup" ? "Account created. Grant owner access in Supabase to manage the vault." : "Welcome back.");
    }
  };

  const signOut = async () => {
    if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) { toast(error.message); return; }
    }
    setPage("welcome");
    setSelected(null);
  };

  const startUpload = (collection?: Collection) => {
    if (!isOwner) { setShowAuth(true); return; }
    setEditing(collection ?? null);
    setDraft(collection ? {
      title: collection.title, platform: collection.platform, category: collection.category,
      public_username: collection.public_username ?? "", description: collection.description,
      website_url: collection.website_url ?? "", visibility: collection.visibility,
      username: "", password: "",
    } : { ...emptyDraft });
    setThumbFile(null);
    setScreenFile(null);
    setScreenPreview("");
    setClearThumbnail(false);
    setClearScreenshot(false);
    setThumbPreview(collection?.thumbnail_url ?? "");
    setSelected(null);
    setPage("upload");
  };

  const fileChanged = (file: File | undefined, target: "thumbnail" | "screenshot") => {
    if (!file) return;
    if (!imageTypes.includes(file.type)) { toast("Use a JPG, PNG or WebP image."); return; }
    const max = target === "thumbnail" ? 5 : 10;
    if (file.size > max * 1024 * 1024) { toast(`Image must be smaller than ${max} MB.`); return; }
    if (target === "thumbnail") {
      setThumbFile(file);
      setClearThumbnail(false);
      setThumbPreview(URL.createObjectURL(file));
    } else {
      setScreenFile(file);
      setScreenPreview(URL.createObjectURL(file));
      setClearScreenshot(false);
    }
  };

  const saveCollection = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || !userId || !isOwner) { toast("Owner access is required to save a collection."); return; }
    const client = supabase;
    if (!draft.title.trim() || !draft.platform.trim() || !draft.category.trim()) {
      toast("Add a title, platform, and category."); return;
    }
    if (draft.website_url && !/^https?:\/\//i.test(draft.website_url)) {
      toast("Website URL must start with http:// or https://."); return;
    }
    setBusy(true);
    setBusyLabel("Preparing collection…");
    let thumbnailUrl = clearThumbnail ? null : editing?.thumbnail_url ?? null;
    let screenshotPath = editing?.screenshot_path ?? null;
    const upload = async (file: File, bucket: string, previous: string | null) => {
      const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
      const path = `${userId}/${crypto.randomUUID()}.${extension}`;
      const { error } = await supabase!.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw error;
      if (previous) await supabase!.storage.from(bucket).remove([previous]);
      return path;
    };
    try {
      if (thumbFile) {
        setBusyLabel("Uploading thumbnail…");
        const path = await upload(thumbFile, "collection-thumbnails", editing?.thumbnail_url?.split("/collection-thumbnails/")[1] ?? null);
        thumbnailUrl = supabase.storage.from("collection-thumbnails").getPublicUrl(path).data.publicUrl;
      } else if (clearThumbnail && editing?.thumbnail_url) {
        const path = editing.thumbnail_url.split("/collection-thumbnails/")[1];
        if (path) {
          const { error } = await supabase.storage.from("collection-thumbnails").remove([path]);
          if (error) throw error;
        }
      }
      if (screenFile) {
        setBusyLabel("Uploading private screenshot…");
        screenshotPath = await upload(screenFile, "private-screenshots", editing?.screenshot_path ?? null);
      } else if (clearScreenshot && editing?.screenshot_path) {
        const { error } = await supabase.storage.from("private-screenshots").remove([editing.screenshot_path]);
        if (error) throw error;
        screenshotPath = null;
      }
      setBusyLabel("Saving collection…");
      const values = {
        owner_id: userId, title: draft.title.trim(), platform: draft.platform.trim(),
        category: draft.category.trim(), public_username: draft.public_username.trim() || null,
        description: draft.description.trim(), thumbnail_url: thumbnailUrl, screenshot_path: screenshotPath,
        website_url: draft.website_url.trim() || null, visibility: draft.visibility, updated_at: new Date().toISOString(),
      };
      let saved: Collection;
      if (editing) {
        const { data, error } = await supabase.from("collections").update(values).eq("id", editing.id).select("*").single();
        if (error) throw error;
        saved = data as Collection;
      } else {
        const { data, error } = await supabase.from("collections").insert(values).select("*").single();
        if (error) throw error;
        saved = data as Collection;
      }
      if (draft.username || draft.password) {
        setBusyLabel("Encrypting private credentials…");
        const { data: old, error: oldError } = await supabase.from("private_credentials").select("*").eq("collection_id", saved.id).maybeSingle();
        if (oldError) throw oldError;
        const encrypt = async (value: string) => {
          const { data, error } = await client.functions.invoke("credential-vault", { body: { action: "encrypt", value } });
          if (error) throw error;
          if (!data?.ciphertext || !data?.iv) throw new Error(data?.error ?? "Credential encryption failed.");
          return data as { ciphertext: string; iv: string };
        };
        const userValue = draft.username ? await encrypt(draft.username) : null;
        const passValue = draft.password ? await encrypt(draft.password) : null;
        const credentials = {
          collection_id: saved.id,
          encrypted_username: userValue?.ciphertext ?? old?.encrypted_username ?? "",
          username_iv: userValue?.iv ?? old?.username_iv ?? "",
          encrypted_password: passValue?.ciphertext ?? old?.encrypted_password ?? "",
          password_iv: passValue?.iv ?? old?.password_iv ?? "",
          updated_at: new Date().toISOString(),
        };
        const { error } = await supabase.from("private_credentials").upsert(credentials, { onConflict: "collection_id" });
        if (error) throw error;
      }
      setBusy(false);
      setPage(editing ? "collection" : "collection");
      toast(editing ? "Collection updated." : draft.visibility === "public" ? "Collection published." : "Collection saved privately.");
      await refresh();
    } catch (error) {
      setBusy(false);
      toast(errorText(error));
    }
  };

  const openDetails = async (item: Collection) => {
    setSelected(item);
    setDetailCredentials(null);
    if (!isOwner || !supabase) return;
    const { data, error } = await supabase.from("private_credentials").select("*").eq("collection_id", item.id).maybeSingle();
    if (error) { toast(error.message); return; }
    if (!data) return;
    try {
      const decrypt = async (ciphertext: string, iv: string) => {
        if (!ciphertext || !iv) return "";
        const { data: result, error: decryptError } = await supabase!.functions.invoke("credential-vault", {
          body: { action: "decrypt", ciphertext, iv },
        });
        if (decryptError) throw decryptError;
        if (typeof result?.value !== "string") throw new Error(result?.error ?? "Credential could not be decrypted.");
        return result.value;
      };
      const [username, password] = await Promise.all([
        decrypt(data.encrypted_username, data.username_iv),
        decrypt(data.encrypted_password, data.password_iv),
      ]);
      setDetailCredentials({ username, password });
    } catch (error) { toast(errorText(error)); }
  };

  const deleteCollection = async () => {
    if (!supabase || !selected || !isOwner) return;
    if (!window.confirm(`Permanently delete "${selected.title}" and its encrypted credentials?`)) return;
    setDeleting(true);
    const { error } = await supabase.from("collections").delete().eq("id", selected.id);
    setDeleting(false);
    if (error) { toast(error.message); return; }
    const thumbnailPath = selected.thumbnail_url?.split("/collection-thumbnails/")[1];
    const mediaCleanup = await Promise.all([
      thumbnailPath ? supabase.storage.from("collection-thumbnails").remove([thumbnailPath]) : Promise.resolve({ error: null }),
      selected.screenshot_path ? supabase.storage.from("private-screenshots").remove([selected.screenshot_path]) : Promise.resolve({ error: null }),
    ]);
    const cleanupFailed = mediaCleanup.some((result) => result.error);
    setSelected(null);
    toast(cleanupFailed ? "Collection deleted; a media file could not be removed." : "Collection deleted.");
    await refresh();
  };

  const toggleVisibility = async (item: Collection) => {
    if (!supabase || !isOwner) return;
    const visibility = item.visibility === "public" ? "private" : "public";
    const { error } = await supabase.from("collections").update({ visibility, updated_at: new Date().toISOString() }).eq("id", item.id);
    if (error) { toast(error.message); return; }
    toast(visibility === "public" ? "Published to Explore." : "Made private.");
    await refresh();
    if (selected) setSelected({ ...selected, visibility });
  };

  const addCategory = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || !userId || !isOwner || !categoryName.trim()) return;
    const { data, error } = await supabase.from("categories").insert({
      owner_id: userId, name: categoryName.trim(), group_name: categoryGroup,
    }).select("id,name,group_name").single();
    if (error) { toast(error.message); return; }
    setCategories((prev) => [...prev, data as Category].sort((a, b) => a.group_name.localeCompare(b.group_name) || a.name.localeCompare(b.name)));
    setCategoryName("");
    toast("Category added.");
  };

  const removeCategory = async (category: Category) => {
    if (!supabase || collections.some((item) => item.category === category.name)) {
      toast("Move collections out of this category before removing it."); return;
    }
    const { error } = await supabase.from("categories").delete().eq("id", category.id);
    if (error) { toast(error.message); return; }
    setCategories((prev) => prev.filter((item) => item.id !== category.id));
    toast("Category removed.");
  };

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    const { error } = await supabase.rpc("update_my_display_name", { new_display_name: displayName.trim() });
    if (error) { toast(error.message); return; }
    if (profile) setProfile({ ...profile, display_name: displayName.trim() });
    toast("Profile updated.");
  };

  const changeMasterPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || password.length < 10) { toast("Choose a password with at least 10 characters."); return; }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) { toast(error.message); return; }
    setPassword("");
    toast("Master password changed.");
  };

  const exportBackup = async () => {
    if (!supabase || !isOwner) return;
    const passphrase = window.prompt("Choose a backup password (at least 12 characters). It cannot be recovered.");
    if (passphrase === null) return;
    if (passphrase.length < 12) { toast("Backup password must contain at least 12 characters."); return; }
    const { data: credentials, error } = await supabase.from("private_credentials").select("*");
    if (error) { toast(error.message); return; }
    const encryptedBackup = {
      format: "pranto-vault-backup-v1",
      exportedAt: new Date().toISOString(),
      collections,
      credentials: credentials ?? [],
    };
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveBackupKey(passphrase, salt);
    const ciphertext = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(encryptedBackup)),
    );
    const exportFile = {
      format: "pranto-encrypted-backup-v1",
      exportedAt: encryptedBackup.exportedAt,
      salt: encodeBase64(salt),
      iv: encodeBase64(iv),
      ciphertext: encodeBase64(new Uint8Array(ciphertext)),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(exportFile, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `pranto-vault-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast("Encrypted backup downloaded. Store it somewhere safe.");
  };

  const importBackup = async (file?: File) => {
    if (!file || !supabase || !userId || !isOwner) return;
    try {
      const encryptedFile = JSON.parse(await file.text()) as {
        format?: string; salt?: string; iv?: string; ciphertext?: string;
      };
      if (encryptedFile.format !== "pranto-encrypted-backup-v1" || !encryptedFile.salt || !encryptedFile.iv || !encryptedFile.ciphertext) {
        throw new Error("This is not a PRANTO KEY STORE encrypted backup.");
      }
      const passphrase = window.prompt("Enter the backup password.");
      if (passphrase === null) return;
      const key = await deriveBackupKey(passphrase, decodeBase64(encryptedFile.salt));
      let plaintext: ArrayBuffer;
      try {
        plaintext = await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: decodeBase64(encryptedFile.iv) }, key, decodeBase64(encryptedFile.ciphertext),
        );
      } catch {
        throw new Error("Backup password is incorrect or the file is damaged.");
      }
      const backup = JSON.parse(new TextDecoder().decode(plaintext)) as {
        format?: string; collections?: Collection[]; credentials?: Array<Record<string, unknown>>;
      };
      if (backup.format !== "pranto-vault-backup-v1" || !Array.isArray(backup.collections) || !Array.isArray(backup.credentials)) {
        throw new Error("This is not a PRANTO KEY STORE encrypted backup.");
      }
      setBusy(true);
      const ids = new Map<string, string>();
      for (const item of backup.collections) {
        const { data, error } = await supabase.from("collections").insert({
          owner_id: userId, title: item.title, platform: item.platform, category: item.category,
          public_username: item.public_username, description: item.description,
          thumbnail_url: item.thumbnail_url, screenshot_path: null, website_url: item.website_url,
          visibility: item.visibility,
        }).select("id").single();
        if (error) throw error;
        ids.set(item.id, data.id);
      }
      for (const credential of backup.credentials) {
        const newId = ids.get(String(credential.collection_id));
        if (!newId) continue;
        const { error } = await supabase.from("private_credentials").insert({
          collection_id: newId,
          encrypted_username: credential.encrypted_username,
          username_iv: credential.username_iv,
          encrypted_password: credential.encrypted_password,
          password_iv: credential.password_iv,
        });
        if (error) throw error;
      }
      setBusy(false);
      await refresh();
      toast("Encrypted backup imported.");
    } catch (error) {
      setBusy(false);
      toast(errorText(error));
    }
  };

  const changePage = (next: Page) => {
    setPage(next);
    setSelected(null);
    setShowAuth(false);
    if (next === "explore") void loadPublic();
  };

  const toggleFavorite = (id: string) => {
    const updated = favoriteIds.includes(id) ? favoriteIds.filter((item) => item !== id) : [...favoriteIds, id];
    setFavoriteIds(updated);
    localStorage.setItem("pranto-favorites", JSON.stringify(updated));
  };

  const categoryOptions = categories.map((item) => item.name);
  const platforms = Array.from(new Set(publicItems.map((item) => item.platform))).sort();

  return <div className={`app-shell${lightTheme ? " light-theme" : ""}${motion ? "" : " reduce-motion"}`}>
    <header className="topbar">
      <Brand onClick={() => changePage(userId ? "dashboard" : "welcome")} />
      <nav className="desktop-nav" aria-label="Main navigation">
        <button className={page === "explore" ? "nav-link active" : "nav-link"} onClick={() => changePage("explore")}>Explore</button>
        {userId && <button className={page === "collection" ? "nav-link active" : "nav-link"} onClick={() => changePage("collection")}>My Collection</button>}
        {userId && isOwner && <button className={page === "upload" ? "nav-link active" : "nav-link"} onClick={() => startUpload()}>Upload</button>}
        {userId && isOwner && <button className={page === "admin" ? "nav-link active" : "nav-link"} onClick={() => changePage("admin")}>Admin</button>}
      </nav>
      <div className="top-actions">
        {userId ? <>
          <button className="icon-button profile-button" onClick={() => changePage("settings")} aria-label="Settings"><UserRound size={17} /></button>
          <span className="profile-name">{profile?.display_name || email.split("@")[0]}</span>
          <button className="glass-button small-button logout-button" onClick={() => void signOut()}><LogOut size={15} /> <span>Log out</span></button>
        </> : <button className="glass-button small-button" onClick={() => { setShowAuth(true); setAuthMode("signin"); }}>Sign in <ArrowUpRight size={14} /></button>}
      </div>
    </header>

    {page === "welcome" && !showAuth && <main className="welcome-screen">
      <div className="welcome-halo" />
      <div className="welcome-copy">
        <div className="eyebrow"><span className="status-dot" /> YOUR DIGITAL COLLECTION, ONE PLACE</div>
        <GlassKey />
        <h1>PRANTO <span>KEY STORE</span></h1>
        <p>A considered home for every account you own.<br />Private by design. Yours to explore.</p>
        <button className="glass-button hero-cta" onClick={() => setShowAuth(true)}><KeyRound size={16} /> Enter your vault <ArrowUpRight size={15} /></button>
        <button className="text-button welcome-explore" onClick={() => changePage("explore")}>Explore public collections <ArrowDownWideNarrow size={14} /></button>
      </div>
      <div className="welcome-footer"><span>SECURE BY DESIGN</span><span className="footer-line" /><span>EST. FOR YOUR DIGITAL LIFE</span></div>
    </main>}

    {showAuth && !userId && <main className="auth-page">
      <div className="auth-card glass-panel">
        <button className="back-link" onClick={() => setShowAuth(false)}><ArrowLeft size={15} /> Back</button>
        <div className="auth-emblem"><LockKeyhole size={23} strokeWidth={1.5} /></div>
        <div className="eyebrow centered-eyebrow">PERSONAL VAULT ACCESS</div>
        <h1>{authMode === "signin" ? "Enter master password" : "Create your vault"}</h1>
        <p className="muted-copy">Your collection stays private, always.</p>
        <form className="auth-form" onSubmit={(event) => void signIn(event)}>
          <label>Email address<input type="email" autoComplete="email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} placeholder="you@example.com" required /></label>
          <label>Master password<div className="password-wrap">
            <input type={showPassword ? "text" : "password"} autoComplete={authMode === "signin" ? "current-password" : "new-password"} value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} placeholder="At least 10 characters" minLength={10} required />
            <button type="button" className="password-toggle" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          </div></label>
          <button className="glass-button primary-button full-button" disabled={busy}>{busy ? <LoaderCircle className="spin" size={16} /> : <KeyRound size={16} />}{authMode === "signin" ? "Unlock vault" : "Create secure account"}<ArrowUpRight size={14} /></button>
        </form>
        <div className="auth-switch">{authMode === "signin" ? "New to the vault?" : "Already have an account?"} <button onClick={() => setAuthMode(authMode === "signin" ? "signup" : "signin")}>{authMode === "signin" ? "Create account" : "Sign in"}</button></div>
        {!supabase && <div className="config-note"><CircleHelp size={15} /> Supabase isn't connected yet. Add the project URL and anon key in <code>.env.local</code>.</div>}
      </div>
    </main>}

    {page === "explore" && <main className="page-content explore-page">
      <div className="section-heading">
        <div><div className="eyebrow">A LITTLE INSPIRATION</div><h1>Explore <span>the collection.</span></h1>
          <p>Discover the digital identities people choose to share.</p></div>
        <div className="explore-count"><Globe2 size={16} /> {filteredPublic.length} public {filteredPublic.length === 1 ? "collection" : "collections"}</div>
      </div>
      <section className="explore-toolbar glass-panel">
        <div className="search-field"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search collections, platforms..." aria-label="Search collections" />{search && <button onClick={() => setSearch("")} aria-label="Clear search"><X size={15} /></button>}</div>
        <div className="toolbar-selects">
          <label className="select-wrap"><Filter size={15} /><select value={filterCategory} onChange={(event) => setFilterCategory(event.target.value)}><option>All categories</option>{Array.from(new Set(publicItems.map((item) => item.category))).sort().map((name) => <option key={name}>{name}</option>)}</select><ChevronDown size={14} /></label>
          <label className="select-wrap platform-filter"><select value={filterPlatform} onChange={(event) => setFilterPlatform(event.target.value)}><option>All platforms</option>{platforms.map((name) => <option key={name}>{name}</option>)}</select><ChevronDown size={14} /></label>
          <button className="icon-button" onClick={() => setSortOrder(sortOrder === "newest" ? "oldest" : "newest")} aria-label={`Sort by ${sortOrder === "newest" ? "oldest" : "newest"}`}><ArrowDownWideNarrow size={17} /></button>
          <div className="view-switch"><button className={viewMode === "grid" ? "selected" : ""} onClick={() => setViewMode("grid")} aria-label="Grid view"><Grid2X2 size={16} /></button><button className={viewMode === "list" ? "selected" : ""} onClick={() => setViewMode("list")} aria-label="List view"><List size={17} /></button></div>
        </div>
      </section>
      {filteredPublic.length ? <div className={`collection-grid ${viewMode === "list" ? "list-view" : ""}`}>
        {filteredPublic.map((item) => <CollectionCard key={item.id} item={item} favorite={favoriteIds.includes(item.id)} onFavorite={() => toggleFavorite(item.id)} onOpen={() => void openDetails(item)} />)}
      </div> : <div className="empty-state glass-panel">
        <div className="empty-symbol"><Globe2 size={26} /></div>
        <h2>{publicItems.length ? "No collections found" : "A quieter kind of public"}</h2>
        <p>{publicItems.length ? "Try a different search or adjust your filters." : "Public collections appear here when the owner chooses to share them."}</p>
        {!supabase && <span className="connection-hint">Connect a Supabase project to load the public gallery.</span>}
        {publicItems.length > 0 && <button className="text-button" onClick={() => { setSearch(""); setFilterCategory("All categories"); setFilterPlatform("All platforms"); }}>Clear filters</button>}
      </div>}
    </main>}

    {page === "dashboard" && <main className="page-content dashboard-page">
      <div className="dashboard-hello">
        <div className="welcome-label"><Sparkles size={15} /> YOUR SPACE, JUST AS YOU LEFT IT</div>
        <h1>Welcome back, <span>{profile?.display_name || email.split("@")[0] || "Pranto"}.</span></h1>
        <p>Your digital world, quietly in order.</p>
      </div>
      {!supabase && <div className="notice-banner"><CircleHelp size={18} /><div><b>Connect your vault</b><span>Add your Supabase project URL and anon key to <code>.env.local</code> to enable secure storage and sign-in.</span></div></div>}
      {userId && !isOwner && <div className="notice-banner"><ShieldCheck size={18} /><div><b>Owner access needed</b><span>Your account is signed in, but an administrator must grant the owner role in Supabase before the vault can be managed.</span></div></div>}
      <div className="stats-grid">
        <StatCard label="Total collections" value={collections.length} icon={<KeyRound size={18} />} caption="Across your platforms" />
        <StatCard label="Public" value={collections.filter((item) => item.visibility === "public").length} icon={<Globe2 size={18} />} caption="Visible in Explore" />
        <StatCard label="Private" value={collections.filter((item) => item.visibility === "private").length} icon={<LockKeyhole size={18} />} caption="Only for your eyes" />
        <StatCard label="Categories" value={categories.length} icon={<Grid2X2 size={18} />} caption="Ways to stay organized" />
      </div>
      <div className="dashboard-lower">
        <section className="recent-section glass-panel">
          <div className="panel-title-row"><div><div className="eyebrow">YOUR DIGITAL LIFE</div><h2>Recently added</h2></div><button className="text-button" onClick={() => changePage("collection")}>View all <ArrowUpRight size={14} /></button></div>
          {loading ? <div className="loading-row"><LoaderCircle className="spin" size={20} /> Loading vault…</div>
            : collections.slice(0, 4).length ? <div className="recent-list">{collections.slice(0, 4).map((item) => <button className="recent-item" key={item.id} onClick={() => void openDetails(item)}>
              <span className="recent-thumb">{item.thumbnail_url ? <img src={item.thumbnail_url} alt="" /> : <KeyRound size={18} />}</span>
              <span className="recent-meta"><b>{item.title}</b><small>{item.platform} <i /> {dateLabel(item.created_at)}</small></span>
              <span className={`visibility-pill ${item.visibility}`}>{item.visibility === "public" ? <Globe2 size={12} /> : <LockKeyhole size={12} />}{item.visibility}</span>
              <ArrowUpRight className="recent-arrow" size={15} />
            </button>)}</div>
            : <div className="empty-inline"><KeyRound size={22} /><span>Your vault is ready for its first collection.</span>{isOwner && <button className="text-button" onClick={() => startUpload()}>Add one <Plus size={14} /></button>}</div>}
        </section>
        <aside className="quick-card glass-panel">
          <div className="quick-key"><GlassKey small /></div>
          <div className="eyebrow">A BETTER KIND OF ORGANIZED</div>
          <h2>Everything in<br />its own place.</h2>
          <p>Keep your digital accounts together, with the privacy you expect.</p>
          <button className="glass-button" onClick={() => isOwner ? startUpload() : setShowAuth(true)}><Plus size={16} /> Add a collection</button>
        </aside>
      </div>
    </main>}

    {page === "collection" && <main className="page-content collection-page">
      <div className="section-heading compact-heading"><div><div className="eyebrow">YOUR PRIVATE SPACE</div><h1>My <span>collection.</span></h1><p>Every account, just the way you left it.</p></div>
        {isOwner && <button className="glass-button" onClick={() => startUpload()}><Plus size={16} /> Add collection</button>}</div>
      <div className="collection-tabs">
        <button className={`tab-pill${collectionTab === "all" ? " active" : ""}`} onClick={() => setCollectionTab("all")}>All <span>{collections.length}</span></button>
        <button className={`tab-pill${collectionTab === "public" ? " active" : ""}`} onClick={() => setCollectionTab("public")}>Public <span>{collections.filter((x) => x.visibility === "public").length}</span></button>
        <button className={`tab-pill${collectionTab === "private" ? " active" : ""}`} onClick={() => setCollectionTab("private")}>Private <span>{collections.filter((x) => x.visibility === "private").length}</span></button>
        <button className={`tab-pill${collectionTab === "favorites" ? " active" : ""}`} onClick={() => setCollectionTab("favorites")}>Favorites <span>{collections.filter((x) => favoriteIds.includes(x.id)).length}</span></button>
        <div className="collection-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find an account" /></div>
      </div>
      {isOwner ? <div className="collection-grid">{collections.filter((item) => {
        const matchesTab = collectionTab === "public" ? item.visibility === "public"
          : collectionTab === "private" ? item.visibility === "private"
            : collectionTab === "favorites" ? favoriteIds.includes(item.id) : true;
        return matchesTab && `${item.title} ${item.platform} ${item.category}`.toLowerCase().includes(search.toLowerCase());
      }).map((item) => <CollectionCard key={item.id} item={item} favorite={favoriteIds.includes(item.id)} onFavorite={() => toggleFavorite(item.id)} onOpen={() => void openDetails(item)} owner />)}</div>
        : <div className="empty-state glass-panel"><div className="empty-symbol"><LockKeyhole size={25} /></div><h2>Your vault is private</h2><p>Sign in with the owner account to view and manage collections.</p>{!userId && <button className="glass-button" onClick={() => setShowAuth(true)}>Sign in <ArrowUpRight size={14} /></button>}</div>}
    </main>}

    {page === "upload" && <main className="page-content form-page">
      <button className="back-link page-back" onClick={() => changePage("collection")}><ArrowLeft size={15} /> My collection</button>
      <div className="form-page-heading"><div className="eyebrow">{editing ? "MAKE IT YOURS" : "ADD TO YOUR VAULT"}</div><h1>{editing ? "Edit collection." : "A new collection."}</h1><p>Keep the details that matter, and share only what you choose.</p></div>
      <form className="collection-form glass-panel" onSubmit={(event) => void saveCollection(event)}>
        <div className="form-columns">
          <div className="form-main">
            <div className="form-section-title"><span>01</span><h2>The essentials</h2></div>
            <div className="form-grid">
              <label>Account title <input maxLength={120} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="e.g. My creator account" required /></label>
              <label>Platform <input maxLength={80} value={draft.platform} onChange={(event) => setDraft({ ...draft, platform: event.target.value })} placeholder="e.g. Instagram" list="platform-list" required /><datalist id="platform-list">{DEFAULT_CATEGORIES.map(([name]) => <option key={name} value={name} />)}</datalist></label>
              <label>Category <span className="select-input"><select value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })}>{categoryOptions.length ? categoryOptions.map((name) => <option key={name}>{name}</option>) : <option>Custom</option>}</select><ChevronDown size={15} /></span></label>
              <label>Public username or UID <input maxLength={100} value={draft.public_username} onChange={(event) => setDraft({ ...draft, public_username: event.target.value })} placeholder="Optional · visible when public" /><small>Only shown publicly if you publish this collection.</small></label>
            </div>
            <label className="wide-label">Description <textarea maxLength={1200} rows={4} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="A little context about this account…" /><small>{draft.description.length} / 1200</small></label>
            <label className="wide-label">Website URL <input type="url" value={draft.website_url} onChange={(event) => setDraft({ ...draft, website_url: event.target.value })} placeholder="https://example.com" /></label>
            <div className="form-section-title credential-title"><span>02</span><h2>Private credentials</h2><ShieldCheck size={16} /></div>
            <div className="private-notice"><LockKeyhole size={17} /><span>Encrypted on the server. These details are never included in the public gallery.</span></div>
            <div className="form-grid credential-grid">
              <label>Private username or email <input autoComplete="off" value={draft.username} onChange={(event) => setDraft({ ...draft, username: event.target.value })} placeholder={editing ? "Leave blank to keep current" : "Optional"} /></label>
              <label>Password <input type="password" autoComplete="new-password" value={draft.password} onChange={(event) => setDraft({ ...draft, password: event.target.value })} placeholder={editing ? "Leave blank to keep current" : "Optional"} /></label>
            </div>
            <div className="form-section-title media-title"><span>03</span><h2>Collection artwork</h2></div>
            <div className="media-fields">
              <div className="upload-field">
                <span className="field-title">Thumbnail <small>JPG, PNG or WebP · up to 5 MB</small></span>
                <label className="image-drop">
                  {thumbPreview ? <img src={thumbPreview} alt="Thumbnail preview" /> : <span className="drop-icon"><ImageIcon size={20} /></span>}
                  <span>{thumbPreview ? "Replace thumbnail" : "Choose thumbnail"}<small>Used in your collection card</small></span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => fileChanged(event.target.files?.[0], "thumbnail")} />
                  {thumbPreview && <button type="button" className="remove-image" onClick={(event) => { event.preventDefault(); setThumbPreview(""); setThumbFile(null); setClearThumbnail(true); }}>Remove</button>}
                </label>
              </div>
              <div className="upload-field">
                <span className="field-title">Private screenshot <small>JPG, PNG or WebP · up to 10 MB</small></span>
                <label className="screenshot-drop">{screenPreview ? <img src={screenPreview} alt="Screenshot preview" /> : <span className="drop-icon"><FileUp size={19} /></span>}<span>{screenFile?.name ?? (editing?.screenshot_path && !clearScreenshot ? "Private screenshot saved" : "Choose a screenshot")}<small>Only available in your signed-in vault</small></span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => fileChanged(event.target.files?.[0], "screenshot")} />{(screenPreview || (editing?.screenshot_path && !clearScreenshot)) && <button type="button" className="remove-image" onClick={(event) => { event.preventDefault(); setScreenFile(null); setScreenPreview(""); setClearScreenshot(true); }}>Remove</button>}</label>
              </div>
            </div>
            <div className="form-section-title visibility-title"><span>04</span><h2>Visibility</h2></div>
            <div className="visibility-options">
              <button type="button" className={`visibility-option${draft.visibility === "private" ? " picked" : ""}`} onClick={() => setDraft({ ...draft, visibility: "private" })}><span className="visibility-icon"><LockKeyhole size={17} /></span><span><b>Private</b><small>Only you can see this</small></span><span className="radio-dot" /></button>
              <button type="button" className={`visibility-option${draft.visibility === "public" ? " picked" : ""}`} onClick={() => setDraft({ ...draft, visibility: "public" })}><span className="visibility-icon"><Globe2 size={17} /></span><span><b>Public</b><small>Listed in Explore</small></span><span className="radio-dot" /></button>
            </div>
            {busy && <div className="upload-progress" role="status"><LoaderCircle className="spin" size={14} /><span>{busyLabel}</span><i /></div>}
            <div className="form-actions"><button type="button" className="text-button" onClick={() => changePage("collection")}>Cancel</button><button className="glass-button primary-button" disabled={busy}>{busy ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />}{editing ? "Save changes" : draft.visibility === "public" ? "Publish collection" : "Save collection"}</button></div>
          </div>
          <aside className="form-preview">
            <div className="eyebrow">CARD PREVIEW</div><h3>How it comes together.</h3>
            <div className="preview-card">
              <div className="preview-image">{thumbPreview ? <img src={thumbPreview} alt="" /> : <div className="preview-placeholder"><KeyRound size={30} /></div>}<span className="preview-platform">{draft.platform || "Platform"}</span></div>
              <div className="preview-info"><span className="category-label">{draft.category || "Category"}</span><b>{draft.title || "Your account title"}</b><p>{draft.description || "A little context will appear here."}</p><small>{draft.visibility === "public" ? <><Globe2 size={12} /> Public</> : <><LockKeyhole size={12} /> Private</>}</small></div>
            </div>
            <div className="preview-security"><ShieldCheck size={17} /><span><b>Private by default.</b> Only you decide what gets shared.</span></div>
          </aside>
        </div>
      </form>
    </main>}

    {page === "settings" && <main className="page-content settings-page">
      <div className="section-heading compact-heading"><div><div className="eyebrow">YOUR PREFERENCES</div><h1>Settings <span>& profile.</span></h1><p>Your account, your rules.</p></div></div>
      {!isOwner ? <div className="empty-state glass-panel"><LockKeyhole size={24} /><h2>Sign in to your account</h2><button className="glass-button" onClick={() => setShowAuth(true)}>Sign in</button></div> : <div className="settings-layout">
        <section className="settings-card glass-panel"><div className="settings-card-heading"><UserRound size={18} /><div><h2>Your profile</h2><p>How you appear in your vault.</p></div></div><form onSubmit={(event) => void saveProfile(event)}><label>Display name<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={80} /></label><label>Email address<input value={email} readOnly /></label><button className="glass-button" type="submit"><Check size={15} /> Save profile</button></form></section>
        <section className="settings-card glass-panel"><div className="settings-card-heading"><LockKeyhole size={18} /><div><h2>Master password</h2><p>Change the password protecting your account.</p></div></div><form onSubmit={(event) => void changeMasterPassword(event)}><label>New password<input type="password" minLength={10} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 10 characters" required /></label><button className="glass-button" type="submit"><ShieldCheck size={15} /> Update password</button></form></section>
        <section className="settings-card glass-panel"><div className="settings-card-heading"><SlidersHorizontal size={18} /><div><h2>Appearance</h2><p>Make the vault feel like yours.</p></div></div><div className="setting-toggle"><span><b>Light theme</b><small>Switch to a brighter canvas</small></span><button className={`switch${lightTheme ? " on" : ""}`} onClick={() => { const next = !lightTheme; setLightTheme(next); localStorage.setItem("pranto-theme", next ? "light" : "dark"); }} aria-label="Toggle light theme"><i /></button></div><div className="setting-toggle"><span><b>Motion effects</b><small>Subtle glass and page animations</small></span><button className={`switch${motion ? " on" : ""}`} onClick={() => { const next = !motion; setMotion(next); localStorage.setItem("pranto-motion", next ? "on" : "off"); }} aria-label="Toggle animations"><i /></button></div></section>
        <section className="settings-card glass-panel"><div className="settings-card-heading"><FileUp size={18} /><div><h2>Encrypted backup</h2><p>Export and import a portable copy of your vault.</p></div></div><div className="backup-actions"><button className="glass-button" onClick={() => void exportBackup()}><ArrowDownWideNarrow size={15} /> Export backup</button><label className="glass-button file-button"><Upload size={15} /> Import backup<input type="file" accept="application/json,.json" onChange={(event) => void importBackup(event.target.files?.[0])} /></label></div><small className="settings-footnote">Private credentials remain encrypted in the backup. Protect this file; it contains your collection data.</small></section>
        <section className="settings-card glass-panel settings-category-card"><div className="settings-card-heading"><Grid2X2 size={18} /><div><h2>Manage categories</h2><p>Create a category that fits your digital life.</p></div></div><form className="add-category-form" onSubmit={(event) => void addCategory(event)}><input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="Category name" maxLength={80} required /><select value={categoryGroup} onChange={(event) => setCategoryGroup(event.target.value)}>{["Social Media", "Gaming", "Email", "Streaming", "Websites", "Custom"].map((item) => <option key={item}>{item}</option>)}</select><button className="icon-button add-category-button" aria-label="Add category"><Plus size={18} /></button></form><div className="category-list">{categories.map((category) => <div key={category.id}><span>{category.name}<small>{category.group_name}</small></span><button className="icon-button subtle-danger" onClick={() => void removeCategory(category)} aria-label={`Remove ${category.name}`}><Trash2 size={15} /></button></div>)}</div></section>
      </div>}
    </main>}

    {page === "admin" && <main className="page-content admin-page">
      <div className="section-heading compact-heading"><div><div className="eyebrow">OWNER CONSOLE</div><h1>Admin <span>overview.</span></h1><p>Manage your collection and what the world can see.</p></div><button className="glass-button" onClick={() => startUpload()}><Plus size={16} /> Add collection</button></div>
      {isOwner ? <>
        <div className="stats-grid admin-stats"><StatCard label="All collections" value={collections.length} icon={<KeyRound size={18} />} caption="Stored in your vault" /><StatCard label="Published" value={collections.filter((x) => x.visibility === "public").length} icon={<Globe2 size={18} />} caption="Available to explore" /><StatCard label="Private" value={collections.filter((x) => x.visibility === "private").length} icon={<LockKeyhole size={18} />} caption="Hidden from public" /><StatCard label="Categories" value={categories.length} icon={<Grid2X2 size={18} />} caption="Across your vault" /></div>
        <section className="admin-table glass-panel"><div className="panel-title-row"><div><div className="eyebrow">COLLECTION CONTROL</div><h2>Published & private</h2></div><button className="text-button" onClick={() => changePage("settings")}><Settings size={14} /> Categories & settings</button></div>
          {collections.map((item) => <div className="admin-row" key={item.id}><span className="admin-thumb">{item.thumbnail_url ? <img src={item.thumbnail_url} alt="" /> : <KeyRound size={17} />}</span><span className="admin-info"><b>{item.title}</b><small>{item.platform} · {item.category}</small></span><span className={`visibility-pill ${item.visibility}`}>{item.visibility}</span><button className="icon-button" onClick={() => startUpload(item)} aria-label={`Edit ${item.title}`}><Pencil size={15} /></button><button className="icon-button" onClick={() => void toggleVisibility(item)} aria-label="Change visibility">{item.visibility === "public" ? <LockKeyhole size={15} /> : <Globe2 size={15} />}</button><button className="icon-button subtle-danger" onClick={() => { setSelected(item); void openDetails(item); }} aria-label={`Manage ${item.title}`}><ArrowUpRight size={15} /></button></div>)}
          {!collections.length && <div className="empty-inline">There are no collections yet. Add your first one to get started.</div>}</section>
      </> : <div className="empty-state glass-panel"><ShieldCheck size={25} /><h2>Owner access required</h2><p>Only the authorized account can open the admin console.</p></div>}
    </main>}

    {selected && page !== "upload" && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
      <section className="detail-modal glass-panel" role="dialog" aria-modal="true" aria-label={`${selected.title} details`}>
        <button className="modal-close icon-button" onClick={() => setSelected(null)} aria-label="Close details"><X size={18} /></button>
        <div className="detail-image">{selected.thumbnail_url ? <img src={selected.thumbnail_url} alt="" /> : <div className="preview-placeholder"><KeyRound size={38} /></div>}<div className="detail-platform">{selected.platform}</div></div>
        <div className="detail-content"><div className="detail-topline"><span className="category-label">{selected.category}</span><span className={`visibility-pill ${selected.visibility}`}>{selected.visibility === "public" ? <Globe2 size={12} /> : <LockKeyhole size={12} />}{selected.visibility}</span></div>
          <h2>{selected.title}</h2><p className="detail-description">{selected.description || "No description added."}</p>
          {selected.public_username && <div className="detail-public-id"><span>PUBLIC USERNAME / UID</span><b>{selected.public_username}</b></div>}
          {selected.website_url && <a className="detail-link" href={selected.website_url} target="_blank" rel="noreferrer"><Globe2 size={15} /> Visit website <ArrowUpRight size={14} /></a>}
          <div className="detail-date">Added {dateLabel(selected.created_at)}</div>
          {isOwner && <div className="private-credential-panel"><div className="credential-heading"><LockKeyhole size={16} /><span><b>Private credentials</b><small>Owner-only · encrypted at rest</small></span><ShieldCheck size={15} /></div>{detailCredentials ? <div className="credential-values">
            <span>Username / email<b>{detailCredentials.username || "Not saved"}</b></span><span>Password<b className="credential-password">{detailCredentials.password || "Not saved"}</b></span>
            {detailCredentials.username && <button className="copy-credential" onClick={() => { void navigator.clipboard.writeText(detailCredentials.username).then(() => toast("Username copied.")); }}><Copy size={13} /> Copy username</button>}
          </div> : <div className="loading-row"><LoaderCircle className="spin" size={16} /> Checking secure vault…</div>}</div>}
          {isOwner && <div className="detail-actions"><button className="glass-button" onClick={() => startUpload(selected)}><Pencil size={15} /> Edit</button><button className="glass-button" onClick={() => void toggleVisibility(selected)}>{selected.visibility === "public" ? <LockKeyhole size={15} /> : <Globe2 size={15} />}{selected.visibility === "public" ? "Make private" : "Publish"}</button><button className="icon-button subtle-danger" onClick={() => void deleteCollection()} disabled={deleting} aria-label="Delete collection">{deleting ? <LoaderCircle className="spin" size={15} /> : <Trash2 size={16} />}</button></div>}
        </div>
      </section>
    </div>}

    <div className="toast-message" role="status" aria-live="polite">{notice && <span><Check size={15} /> {notice}</span>}</div>
    {userId && <nav className="mobile-nav" aria-label="Mobile navigation">
      <button className={page === "dashboard" ? "active" : ""} onClick={() => changePage("dashboard")}><LayoutDashboard size={19} /><small>Home</small></button>
      <button className={page === "explore" ? "active" : ""} onClick={() => changePage("explore")}><Globe2 size={19} /><small>Explore</small></button>
      <button className={page === "collection" ? "active" : ""} onClick={() => changePage("collection")}><KeyRound size={19} /><small>My vault</small></button>
      {isOwner && <button onClick={() => startUpload()}><Plus size={19} /><small>Add</small></button>}
      <button className={page === "settings" ? "active" : ""} onClick={() => changePage("settings")}><Settings size={19} /><small>Settings</small></button>
    </nav>}
    {!userId && <footer className="public-footer"><span>PRANTO KEY STORE</span><span>Your digital collection, one place.</span><button onClick={() => changePage("explore")}>Explore gallery <ArrowUpRight size={12} /></button></footer>}
  </div>;
}

function StatCard({ label, value, icon, caption }: { label: string; value: number; icon: React.ReactNode; caption: string }) {
  return <article className="stat-card glass-panel"><div className="stat-icon">{icon}</div><span className="stat-label">{label}</span><strong>{value}</strong><small>{caption}</small></article>;
}

function CollectionCard({ item, favorite, onFavorite, onOpen, owner = false }: {
  item: Collection; favorite: boolean; onFavorite: () => void; onOpen: () => void; owner?: boolean;
}) {
  return <article className="collection-card glass-panel">
    <button className="card-open" onClick={onOpen} aria-label={`View ${item.title} details`}>
      <div className="card-image">{item.thumbnail_url ? <img src={item.thumbnail_url} alt="" loading="lazy" /> : <div className="preview-placeholder"><KeyRound size={28} /></div>}
        <span className="platform-chip">{item.platform}</span>{owner && <span className={`card-visibility ${item.visibility}`}><i /></span>}
      </div>
      <div className="card-body"><span className="category-label">{item.category}</span><h3>{item.title}</h3>
        {item.public_username && <div className="public-handle">{item.public_username}</div>}
        <p>{item.description || "A digital collection."}</p><div className="card-foot"><span>{dateLabel(item.created_at)}</span><span className="view-detail">View details <ArrowUpRight size={13} /></span></div>
      </div>
    </button>
    <button className={`favorite-button${favorite ? " favorited" : ""}`} onClick={onFavorite} aria-label={favorite ? "Remove from favorites" : "Add to favorites"}><Heart size={16} fill={favorite ? "currentColor" : "none"} /></button>
  </article>;
}

export default App;
