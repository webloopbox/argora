// Prints the film-time cues the score must follow (see generate-music.py).
import { musicCues } from "../src/lib/film";
process.stdout.write(JSON.stringify(musicCues));
