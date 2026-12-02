export interface DialogNode {
  text: string;
  /** `next: null` ends the conversation. */
  choices: { label: string; next: string | null }[];
}

export interface DialogDef {
  id: string;
  speaker: string;
  portrait: 'dez';
  nodes: Record<string, DialogNode>;
  start: string;
}

/** Conversations. Original writing. */
export const DIALOGS: Record<string, DialogDef> = {
  dez_call_1: {
    id: 'dez_call_1',
    speaker: 'Uncle Dez',
    portrait: 'dez',
    start: 'hello',
    nodes: {
      hello: {
        text: "Kid! You called from the payphone like I said. You listen. That already puts you ahead of your cousin Darryl.",
        choices: [
          { label: 'Who even are you?', next: 'who' },
          { label: 'Why am I living in an RV?', next: 'why' },
        ],
      },
      who: {
        text: "Your Uncle Dez. Your mom's brother. The one nobody brings up at Thanksgiving. I'm currently… away. Upstate. Long story, short sentence.",
        choices: [{ label: 'So why am I here?', next: 'why' }],
      },
      why: {
        text: "Factory closed, rent tripled, and you've got nothing. Nothing's a great place to start a business — nowhere to go but up. The RV and the crate? Consider them a going-away present. Mine, not yours.",
        choices: [{ label: 'What kind of business?', next: 'biz' }],
      },
      biz: {
        text: "Gardening. Very… specialized gardening. You've got seeds and soil. Start small: grow a little, sell a little. Pump N' Go down the road stocks supplies — whenever Gus remembers to open.",
        choices: [{ label: 'Anything I should worry about?', next: 'voss' }],
      },
      voss: {
        text: "One thing. Detective Harlan Voss. Long coat, sad eyes, smells like burnt coffee. He's the reason I'm upstate. If he comes sniffing around, you're just a kid who really likes camping.",
        choices: [
          { label: 'Got it. Camping.', next: 'bye' },
          { label: "I think he's already been in the RV.", next: 'card' },
        ],
      },
      card: {
        text: "…Already? Then he's still sore about me. Don't panic. Panicking is for people with savings. Keep your head down and your plants watered.",
        choices: [{ label: 'Okay.', next: 'bye' }],
      },
      bye: {
        text: "That's my phone time. Go take a look at Pump N' Go. And kid — the blue jug in the RV. Don't. Touch. It.",
        choices: [{ label: '[Hang up]', next: null }],
      },
    },
  },
};
