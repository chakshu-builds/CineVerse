export const APP_CONFIG = {
  defaultMovieId: "king",
  defaultAuditoriumSlug: "grand",
  defaultAuditoriumId: "aud_imax_grand",
  storageKeys: {
    introSeen: "cineverse-intro-seen",
    selectedMovie: "cineverse_selected_movie",
    demoBookings: "cineverse_demo_bookings_v1",
    demoHolds: "cineverse_demo_holds_v1",
    ticketAccessPrefix: "cineverse_ticket_access_",
  },
  booking: {
    defaultHoldMinutes: 5,
    maxSeatsPerBooking: 10,
  },
  assets: {
    auditoriumShowcase: "/theatres/grand/cinema-showcase.png",
  },
} as const;
