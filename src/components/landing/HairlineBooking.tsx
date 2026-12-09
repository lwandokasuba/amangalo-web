import { BOOKING_REST_SVG } from './bookingRest';
import { HairlineMount } from './HairlineMount';

/**
 * The Hairline booking board (public/hairline/booking.v1.js on the unedited Hairline kernel). The rest pose is
 * server-rendered here, so the board shows before any script, with scripting off and in Lite mode, and the
 * string ships once, in the HTML. HairlineMount then makes it answer the pointer.
 */
export function HairlineBooking({ className }: { className?: string }) {
  return (
    <figure className={className}>
      <div
        id="booking-board"
        data-hairline="booking"
        role="img"
        aria-label="A booking board: three courts, each with a row of hour slots. Point at a slot to lift it."
        dangerouslySetInnerHTML={{ __html: BOOKING_REST_SVG }}
      />
      <HairlineMount stageId="booking-board" />
    </figure>
  );
}
