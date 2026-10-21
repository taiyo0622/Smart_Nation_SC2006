-- Optional Parent-entered readiness; never infer it from lesson availability.
-- Existing rows retain NULL and their original time windows.
ALTER TABLE availability_slots
  ADD COLUMN departure_time TIME(0),
  ADD CONSTRAINT availability_slots_departure_check CHECK (
    departure_time IS NULL OR (
      departure_time < end_time
      AND EXTRACT(SECOND FROM departure_time) = 0
    )
  );
