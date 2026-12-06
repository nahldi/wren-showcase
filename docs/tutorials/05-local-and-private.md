# Make it fully local and private
> One switch. After it, no request leaves this PC.

## What you will do

Run Wren on a model that lives on your own machine, then prove nothing goes out.

## Steps

1. Install Ollama from ollama.com, then in a terminal run `ollama pull qwen2.5vl:7b` once. Keep `ollama serve` running (it starts itself on Windows after install).
2. Open **Models**. The *Ollama (on this PC)* card should say **Running** with the number of models it found. If it says *Not running*, start Ollama and click the refresh icon on the card.
3. On the Ollama card, click the model pill, pick `qwen2.5vl:7b`, and press **chat** so it is used for answers. Do the same for **vision** if you want screen reading to stay local too.
4. At the top of **Models**, switch on **Local only**. The card highlights, every cloud provider greys out with *Off in local-only mode*, and the window shows the state everywhere it matters.
5. Hold `Ctrl` + `Alt` and ask something. The answer now comes from your own PC.

## What else stays local

- Speech to text: **Voice** uses Whisper on this PC by default. Keep it that way.
- Voices: pick one from **Windows voices** in **Voice**, or any voice carrying the *offline* badge, for a setup that never reaches the network. The local neural voice needs one download first and then runs here too.
- History and memory: always on this PC, in the data folder shown in **About**.

## Proving it

With local only on, open Windows Task Manager, Performance tab, your network adapter. Ask a few questions. The graph does not move for Wren. Turn local only off and the switch is the only thing you changed.

## Clearing everything

**Privacy** has a one-click erase of history, screenshots, memory, reminders, saved drawings, task logs and saved keys. It asks once, then it is gone. Settings stay.
