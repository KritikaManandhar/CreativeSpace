"use client";

import {
  CentralizedFloatingMessenger,
  type InboxFilterTab,
} from "./CentralizedFloatingMessenger";
import {
  openBookingMessenger,
  openIdeaMessenger,
  openCentralizedMessenger,
} from "@/lib/centralizedMessaging";

export {
  CentralizedFloatingMessenger,
  openBookingMessenger,
  openIdeaMessenger,
  openCentralizedMessenger,
  type InboxFilterTab,
};

/**
 * Backwards-compatible export of the floating messenger.
 * Evolved into the Centralized Atelier Messaging system covering both Bookings and Ideas.
 */
export const BookingFloatingMessenger = CentralizedFloatingMessenger;

export default CentralizedFloatingMessenger;
