import { createElement, type ComponentType } from "react";
import { Activity, AlarmClock, Ambulance, Apple, Archive, Axe, Baby, BadgeDollarSign, Bandage, Banknote, Barcode, Battery, Bean,
  Bed, Beef, Bell, Bike, Bird, Book, BookOpen, Bookmark, Boxes, Briefcase, Bug, Building, Building2, Bus, Cable, Calculator,
  Calendar, CalendarCheck, CalendarClock, CalendarDays, CalendarRange, Camera, Car, Carrot, ChartBar, ChartColumn, ChartLine,
  ChartPie, ChefHat, Cherry, Citrus, Clipboard, ClipboardCheck, ClipboardList, Clock, CloudLightning, CloudRain, CloudSun, Coffee,
  Cog, Coins, Construction, Contact, Container, CreditCard, Database, DoorOpen, Drill, Droplet, Droplets, Egg, Factory, File,
  FileSpreadsheet, FileText, Files, FireExtinguisher, Fish, Flag, Flame, Flower, Folder, FolderOpen, Forklift, Fuel, Gauge, Gift,
  Globe, GraduationCap, Grape, Hammer, HandCoins, HandHelping, Handshake, HardHat, Heart, HeartPulse, History, Hospital, Hotel,
  Hourglass, House, IdCard, Inbox, Kanban, Key, Landmark, Layers, Leaf, LeafyGreen, Lightbulb, ListChecks, ListTodo, Lock, Mail,
  Map as MapDrawing, MapPin, Megaphone, MessageCircle, MessageSquare, Mic, Milk, Moon, Mountain, Navigation, Newspaper, NotebookPen, Package,
  PackageCheck, PackageOpen, PaintRoller, Paintbrush, Paperclip, PawPrint, Percent, PersonStanding, Phone, Pickaxe, PiggyBank,
  Pill, Pin, Plane, Plug, Presentation, Printer, QrCode, Rabbit, Radio, Receipt, Route, Ruler, Scale, School, Scissors, Send,
  Settings, Shield, ShieldAlert, ShieldCheck, Ship, ShoppingBag, ShoppingCart, Shovel, Shrub, Sigma, Signpost, Siren, Smartphone,
  Smile, Snowflake, Sprout, Squirrel, Star, Stethoscope, StickyNote, Store, Sun, Sunrise, Sunset, Syringe, Table, Tag, Target,
  Tent, Thermometer, Ticket, Timer, Tractor, TrainFront, TreeDeciduous, TreePine, Trees, TrendingDown, TrendingUp, TriangleAlert,
  Truck, User, UserCheck, UserPlus, Users, Utensils, Video, Wallet, Warehouse, Watch, Waves, Wheat, Wifi, Wind, Wrench, Zap } from "lucide-react";
import type { LucideIcon } from "lucide-react";

/// The trades the icons of a menu are grouped in, in the order «Elegir ícono» offers them (IC2-A, 2026-12-21).
export const menuIconGroups = ["general", "people", "logistics", "commerce", "farm", "time", "workshop", "safety", "data", "communication", "places"] as const;
export type MenuIconGroup = (typeof menuIconGroups)[number];

/// The icons of a folder of the first level, which is a menu (CM1, 2026-11-20; IC2-A, 2026-12-21): about two hundred generic ones by
/// trade, in the order and with the names the server keeps in `BusinessFormFolder.MenuIcons`. What each one is called, and the words
/// that find it, are in `common` (`menuIcons`, `menuIconWords`).
export const menuIconNames = [
  // The twelve of CM1, in their order: a new folder takes the first one no other folder uses.
  "folder", "truck", "package", "receipt", "users", "calendar", "clipboard", "chart", "wrench", "store", "leaf", "file",
  "folder-open", "file-text", "files", "clipboard-list", "clipboard-check", "notebook-pen", "book", "book-open", "bookmark",
  "archive", "inbox", "layers", "tag", "star", "flag", "bell", "heart", "pin", "paperclip", "sticky-note",
  "user", "user-plus", "user-check", "contact", "id-card", "handshake", "briefcase", "graduation-cap", "person-standing", "baby",
  "hand-helping", "smile",
  "boxes", "package-open", "package-check", "container", "warehouse", "forklift", "map-pin", "map", "route", "navigation",
  "signpost", "fuel", "car", "bus", "bike", "ship", "plane", "train-front",
  "shopping-cart", "shopping-bag", "wallet", "banknote", "credit-card", "landmark", "calculator", "coins", "hand-coins",
  "piggy-bank", "dollar", "percent", "scale", "ticket", "gift", "barcode", "qr-code",
  "sprout", "wheat", "tractor", "trees", "tree-pine", "tree", "shrub", "flower", "leafy-green", "apple", "grape", "citrus",
  "cherry", "carrot", "bean", "beef", "milk", "egg", "fish", "bird", "rabbit", "squirrel", "paw-print", "bug", "shovel",
  "mountain", "waves", "cloud-rain", "cloud-sun", "storm", "snowflake", "wind", "sun", "droplet", "droplets", "thermometer",
  "calendar-days", "calendar-check", "calendar-clock", "calendar-range", "clock", "timer", "alarm-clock", "hourglass", "history",
  "watch", "sunrise", "sunset", "moon",
  "hammer", "settings", "cog", "drill", "paint-roller", "paintbrush", "ruler", "scissors", "pickaxe", "axe", "plug", "cable",
  "zap", "battery", "lightbulb", "factory", "hard-hat", "construction",
  "heart-pulse", "stethoscope", "pill", "syringe", "bandage", "hospital", "ambulance", "shield", "shield-check", "shield-alert",
  "lock", "key", "siren", "flame", "extinguisher", "alert",
  "chart-bar", "chart-pie", "chart-line", "trending-up", "trending-down", "activity", "target", "gauge", "table", "spreadsheet",
  "database", "list-checks", "list-todo", "kanban", "sigma", "presentation",
  "mail", "phone", "smartphone", "message-circle", "message-square", "megaphone", "send", "globe", "wifi", "radio", "camera",
  "video", "mic", "printer", "newspaper",
  "house", "building", "building-2", "school", "hotel", "utensils", "chef-hat", "coffee", "bed", "door-open", "tent",
] as const;
export type MenuIconName = (typeof menuIconNames)[number];

// The Lucide drawing of each one, by trade.
const drawings: { readonly [Group in MenuIconGroup]: Partial<Readonly<Record<MenuIconName, LucideIcon>>> } = {
  general: {
    folder: Folder, clipboard: Clipboard, file: File, "folder-open": FolderOpen, "file-text": FileText, files: Files,
    "clipboard-list": ClipboardList, "clipboard-check": ClipboardCheck, "notebook-pen": NotebookPen, book: Book,
    "book-open": BookOpen, bookmark: Bookmark, archive: Archive, inbox: Inbox, layers: Layers, tag: Tag, star: Star, flag: Flag,
    bell: Bell, heart: Heart, pin: Pin, paperclip: Paperclip, "sticky-note": StickyNote,
  },
  people: {
    users: Users, user: User, "user-plus": UserPlus, "user-check": UserCheck, contact: Contact, "id-card": IdCard,
    handshake: Handshake, briefcase: Briefcase, "graduation-cap": GraduationCap, "person-standing": PersonStanding, baby: Baby,
    "hand-helping": HandHelping, smile: Smile,
  },
  logistics: {
    truck: Truck, package: Package, boxes: Boxes, "package-open": PackageOpen, "package-check": PackageCheck,
    container: Container, warehouse: Warehouse, forklift: Forklift, "map-pin": MapPin, map: MapDrawing, route: Route,
    navigation: Navigation, signpost: Signpost, fuel: Fuel, car: Car, bus: Bus, bike: Bike, ship: Ship, plane: Plane,
    "train-front": TrainFront,
  },
  commerce: {
    receipt: Receipt, store: Store, "shopping-cart": ShoppingCart, "shopping-bag": ShoppingBag, wallet: Wallet,
    banknote: Banknote, "credit-card": CreditCard, landmark: Landmark, calculator: Calculator, coins: Coins,
    "hand-coins": HandCoins, "piggy-bank": PiggyBank, dollar: BadgeDollarSign, percent: Percent, scale: Scale, ticket: Ticket,
    gift: Gift, barcode: Barcode, "qr-code": QrCode,
  },
  farm: {
    leaf: Leaf, sprout: Sprout, wheat: Wheat, tractor: Tractor, trees: Trees, "tree-pine": TreePine, tree: TreeDeciduous,
    shrub: Shrub, flower: Flower, "leafy-green": LeafyGreen, apple: Apple, grape: Grape, citrus: Citrus, cherry: Cherry,
    carrot: Carrot, bean: Bean, beef: Beef, milk: Milk, egg: Egg, fish: Fish, bird: Bird, rabbit: Rabbit, squirrel: Squirrel,
    "paw-print": PawPrint, bug: Bug, shovel: Shovel, mountain: Mountain, waves: Waves, "cloud-rain": CloudRain,
    "cloud-sun": CloudSun, storm: CloudLightning, snowflake: Snowflake, wind: Wind, sun: Sun, droplet: Droplet,
    droplets: Droplets, thermometer: Thermometer,
  },
  time: {
    calendar: Calendar, "calendar-days": CalendarDays, "calendar-check": CalendarCheck, "calendar-clock": CalendarClock,
    "calendar-range": CalendarRange, clock: Clock, timer: Timer, "alarm-clock": AlarmClock, hourglass: Hourglass,
    history: History, watch: Watch, sunrise: Sunrise, sunset: Sunset, moon: Moon,
  },
  workshop: {
    wrench: Wrench, hammer: Hammer, settings: Settings, cog: Cog, drill: Drill, "paint-roller": PaintRoller,
    paintbrush: Paintbrush, ruler: Ruler, scissors: Scissors, pickaxe: Pickaxe, axe: Axe, plug: Plug, cable: Cable, zap: Zap,
    battery: Battery, lightbulb: Lightbulb, factory: Factory, "hard-hat": HardHat, construction: Construction,
  },
  safety: {
    "heart-pulse": HeartPulse, stethoscope: Stethoscope, pill: Pill, syringe: Syringe, bandage: Bandage, hospital: Hospital,
    ambulance: Ambulance, shield: Shield, "shield-check": ShieldCheck, "shield-alert": ShieldAlert, lock: Lock, key: Key,
    siren: Siren, flame: Flame, extinguisher: FireExtinguisher, alert: TriangleAlert,
  },
  data: {
    chart: ChartColumn, "chart-bar": ChartBar, "chart-pie": ChartPie, "chart-line": ChartLine, "trending-up": TrendingUp,
    "trending-down": TrendingDown, activity: Activity, target: Target, gauge: Gauge, table: Table, spreadsheet: FileSpreadsheet,
    database: Database, "list-checks": ListChecks, "list-todo": ListTodo, kanban: Kanban, sigma: Sigma,
    presentation: Presentation,
  },
  communication: {
    mail: Mail, phone: Phone, smartphone: Smartphone, "message-circle": MessageCircle, "message-square": MessageSquare,
    megaphone: Megaphone, send: Send, globe: Globe, wifi: Wifi, radio: Radio, camera: Camera, video: Video, mic: Mic,
    printer: Printer, newspaper: Newspaper,
  },
  places: {
    house: House, building: Building, "building-2": Building2, school: School, hotel: Hotel, utensils: Utensils,
    "chef-hat": ChefHat, coffee: Coffee, bed: Bed, "door-open": DoorOpen, tent: Tent,
  },
};

const entries = menuIconGroups.flatMap(group => Object.entries(drawings[group]).map(([name, icon]) => [name as MenuIconName, { group, icon: icon as LucideIcon }] as const));
const byName = new Map(entries);
// Each name in one trade only: `menuIcons.test.ts` loads this module, so a repeated one fails there.
if (byName.size !== entries.length) throw new Error("A menu icon is in two trades.");

/// Each icon drawn with the stroke of the set (section 7.2), decorative: whoever shows it names it.
export const menuIcons = Object.fromEntries(menuIconNames.map(name => {
  const Drawing = byName.get(name)!.icon;
  const MenuIcon = ({ className }: { className?: string }) => createElement(Drawing, { className, strokeWidth: 1.5, "aria-hidden": true });
  return [name, MenuIcon];
})) as Readonly<Record<MenuIconName, ComponentType<{ className?: string }>>>;

const byGroup = new Map(menuIconGroups.map(group => [group, menuIconNames.filter(name => byName.get(name)!.group === group)] as const));

/// The icons of a trade, in the order of the list.
export function menuIconsOf(group: MenuIconGroup): readonly MenuIconName[] {
  return byGroup.get(group)!;
}

export function isMenuIconName(value: string): value is MenuIconName {
  return byName.has(value as MenuIconName);
}
