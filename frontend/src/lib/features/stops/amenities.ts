import { Accessibility, Armchair, House, MonitorDot, Ticket } from '@lucide/svelte';

/** Everyday wording for the stop equipment passengers can search by. */
export const AMENITIES = [
  {
    value: 'accessible',
    field: 'wheelchair_accessible',
    label: 'Nástup bez schodů',
    /** Fits a filter chip. */
    short: 'Bez schodů',
    icon: Accessibility
  },
  {
    value: 'shelter',
    field: 'has_shelter',
    label: 'Střecha nad hlavou',
    /** Fits a filter chip. */
    short: 'Přístřešek',
    icon: House
  },
  {
    value: 'tickets',
    field: 'has_ticket_machine',
    label: 'Jízdenky na místě',
    /** Fits a filter chip. */
    short: 'Automat',
    icon: Ticket
  }
] as const;

/** Everything a stop can be equipped with, for its own page and the administration. */
export const EQUIPMENT = [
  ...AMENITIES,
  { value: 'bench', field: 'has_bench', label: 'Lavička', short: 'Lavička', icon: Armchair },
  {
    value: 'display',
    field: 'has_display',
    label: 'Informační tabule',
    short: 'Tabule',
    icon: MonitorDot
  }
] as const;

export type EquipmentField = (typeof EQUIPMENT)[number]['field'];

export type AmenityValue = (typeof AMENITIES)[number]['value'];
