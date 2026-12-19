import { CalendarDays, CircleDollarSign, Ellipsis, Home, LayoutList, MapPin, Plus, Star, Sun, Swords, Ticket, Users } from 'lucide-react';
import type { NavIcon } from '@/lib/spaces';

export const NAV_ICON: Record<NavIcon, typeof Home> = {
  home: Home,
  matches: Swords,
  bookings: Ticket,
  following: Star,
  list: LayoutList,
  create: Plus,
  today: Sun,
  calendar: CalendarDays,
  people: Users,
  money: CircleDollarSign,
  more: Ellipsis,
  venues: MapPin,
};
