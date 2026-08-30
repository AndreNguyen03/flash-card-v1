-- Enable Supabase Realtime for cross-device sync
ALTER PUBLICATION supabase_realtime ADD TABLE topics;
ALTER PUBLICATION supabase_realtime ADD TABLE flashcards;
ALTER PUBLICATION supabase_realtime ADD TABLE review_logs;
