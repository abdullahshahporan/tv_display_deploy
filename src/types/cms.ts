// ==========================================
// CMS Database Types — Landing Page Content
// Maps to the 12 cms_* tables in Supabase
// ==========================================

export type CmsNewsCategory = 'NEWS' | 'EVENT' | 'ACTIVITY';
export type CmsResearchCategory = 'PUBLICATION' | 'JOURNAL' | 'CONFERENCE' | 'UGC_PROJECT' | 'GRANT';
export type CmsGalleryCategory = 'CAMPUS' | 'EVENT' | 'LAB' | 'GENERAL';
export type CmsDegreeType = 'UNDERGRADUATE' | 'POSTGRADUATE' | 'PHD';

export interface CmsHeroSlide {
  id: string;
  image_path: string;
  title: string | null;
  subtitle: string | null;
  cta_text: string | null;
  cta_link: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CmsDepartmentInfo {
  id: string;
  key: string;
  value: string | null;
  value_type: string;
  updated_at: string;
}

export interface CmsHodMessage {
  id: string;
  name: string;
  designation: string;
  photo_path: string | null;
  message: string;
  tenure_start: string | null;
  tenure_end: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CmsStat {
  id: string;
  label: string;
  value: string;
  icon: string | null;
  display_order: number;
  is_active: boolean;
  updated_at: string;
}

export interface CmsNewsEvent {
  id: string;
  title: string;
  slug: string | null;
  excerpt: string | null;
  body: string | null;
  image_path: string | null;
  category: CmsNewsCategory;
  is_featured: boolean;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CmsResearchHighlight {
  id: string;
  title: string;
  description: string | null;
  image_path: string | null;
  category: CmsResearchCategory;
  external_link: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
}

export interface CmsLabFacility {
  id: string;
  name: string;
  description: string | null;
  image_path: string | null;
  room_number: string | null;
  equipment: string[];
  display_order: number;
  is_active: boolean;
  created_at: string;
}

export interface CmsClubActivity {
  id: string;
  name: string;
  description: string | null;
  logo_path: string | null;
  external_link: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
}

export interface CmsGalleryItem {
  id: string;
  image_path: string;
  caption: string | null;
  category: CmsGalleryCategory;
  display_order: number;
  is_active: boolean;
  created_at: string;
}

export interface CmsNavigationLink {
  id: string;
  label: string;
  url: string;
  section: string;
  icon: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
}

export interface CmsPageSection {
  id: string;
  section_key: string;
  title: string | null;
  subtitle: string | null;
  is_visible: boolean;
  display_order: number;
  updated_at: string;
}

export interface CmsProgram {
  id: string;
  name: string;
  short_name: string | null;
  degree_type: CmsDegreeType;
  description: string | null;
  duration: string | null;
  total_credits: number | null;
  is_active: boolean;
  display_order: number;
  created_at: string;
}

// ==========================================
// TV Display CMS Types
// Maps to cms_tv_announcements, cms_tv_ticker, cms_tv_settings
// ==========================================

export type TvAnnouncementType = 'notice' | 'class-test' | 'assignment' | 'lab-test' | 'quiz' | 'event' | 'other';
export type TvAnnouncementPriority = 'low' | 'medium' | 'high';
export type TvTarget = string; // 'all' | 'TV1' | 'TV2' | 'TV3' | ... (dynamic from cms_tv_devices)

export interface CmsTvDevice {
  id: string;
  name: string;
  label: string | null;
  location: string | null;
  is_active: boolean;
  show_room_schedule: boolean;
  show_faculty_info?: boolean;
  created_at: string;
  updated_at: string;
}

export interface CmsTvAnnouncement {
  id: string;
  title: string;
  content: string;
  type: TvAnnouncementType;
  course_code: string | null;
  priority: TvAnnouncementPriority;
  scheduled_date: string | null;
  target: TvTarget;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CmsTvTicker {
  id: string;
  label: string;
  text: string;
  type: TvAnnouncementType;
  course_code: string | null;
  announcement_id: string | null;
  target: TvTarget;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

export interface CmsTvSetting {
  id: string;
  key: string;
  value: string;
  updated_at: string;
}

export interface CmsTvEvent {
  media_fit?: 'contain' | 'cover' | 'fill';
  media_scale?: number;
  id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  image_url: string | null;
  speaker_name: string | null;
  speaker_image_url: string | null;
  event_date: string | null;
  event_time: string | null;
  location: string | null;
  badge_text: string | null;
  target: TvTarget;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

/** Aggregated TV display data fetched in one batch */
export interface TvDisplayData {
  announcements: CmsTvAnnouncement[];
  ticker: CmsTvTicker[];
  events: CmsTvEvent[];
  settings: Record<string, string>;
}

// Aggregated data for the landing page
export interface LandingPageData {
  heroSlides: CmsHeroSlide[];
  departmentInfo: Record<string, string>;
  hodMessage: CmsHodMessage | null;
  stats: CmsStat[];
  news: CmsNewsEvent[];
  research: CmsResearchHighlight[];
  labs: CmsLabFacility[];
  clubs: CmsClubActivity[];
  gallery: CmsGalleryItem[];
  navLinks: CmsNavigationLink[];
  pageSections: CmsPageSection[];
  programs: CmsProgram[];
}
