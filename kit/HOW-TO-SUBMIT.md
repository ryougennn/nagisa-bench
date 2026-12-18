# Nagisa Bench: how to submit

Thanks for helping! One run takes one fresh agent session.

1. Unzip this folder and open a terminal in it.
2. Start a **fresh** session of your coding agent here (Claude Code, Codex CLI, Gemini CLI, ...).
   - Turn web access off. In Claude Code, for example: `claude --disallowedTools "WebSearch,WebFetch"`. For other tools, deny or disable their web search and fetch tools.
   - Let it write files and run commands in this folder.
3. Send exactly one message: `Do the task in TASK.md.`
4. Don't help, correct or retry, even if it goes badly: failures are results too. If it asks you anything, reply only `Use your best judgement.`
5. When it stops, open `submission.json`. The agent filled in every field it could. Fix anything wrong and replace any "unknown" (leave "features" as the agent wrote it):
   - "effort": the reasoning or thinking level, as your tool names it (e.g. "high"), or "default";
   - "settings": anything else you changed from the default, or "default";
   - "web access off": "yes" if web tools were off;
   - "submitted by": the name to credit on the site, or leave it blank;
   - "input tokens", "output tokens", "cached tokens" (input read from cache), "estimated price" (e.g. "$1.20"): the session's totals as your tool reports them (in Claude Code, `/cost`), or "unknown".
6. Run `python3 pack.py` again (it picks up your edits to submission.json) and send back `submission.zip`.
