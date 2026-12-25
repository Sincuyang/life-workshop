import type { EventMood } from "../../types";

export const eventMoodPresets: EventMood[] = [
  { id: "happy", emoji: "😊", label: "开心", valence: 0.78, energy: 0.62 },
  { id: "excited", emoji: "🤩", label: "兴奋", valence: 0.86, energy: 0.9 },
  { id: "content", emoji: "😌", label: "满足", valence: 0.72, energy: 0.3 },
  { id: "calm", emoji: "🙂", label: "平静", valence: 0.42, energy: 0.34 },
  { id: "hopeful", emoji: "🤗", label: "期待", valence: 0.7, energy: 0.68 },
  { id: "thinking", emoji: "🤔", label: "思考", valence: 0.05, energy: 0.52 },
  { id: "tired", emoji: "😮‍💨", label: "疲惫", valence: -0.35, energy: 0.12 },
  { id: "anxious", emoji: "😟", label: "焦虑", valence: -0.62, energy: 0.76 },
  { id: "sad", emoji: "😢", label: "难过", valence: -0.78, energy: 0.22 },
  { id: "angry", emoji: "😠", label: "生气", valence: -0.72, energy: 0.88 },
  { id: "touched", emoji: "🥹", label: "感动", valence: 0.58, energy: 0.56 },
  { id: "celebrate", emoji: "🥳", label: "庆祝", valence: 0.94, energy: 0.88 },
];
