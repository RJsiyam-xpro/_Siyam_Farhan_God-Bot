const fs = require("fs-extra");
const path = require("path");
const axios = require("axios");
const vm = require("vm");

const GEMINI_API_KEY = "AQ.Ab8RN6Kq8bSYd7qspEWQBA00rtEzqNPsYy5VOU9uKSTgipS7oQ";
const GROQ_API_KEY = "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";

const AUTHOR_NAME = "𝐒𝐈𝐘𝐀𝐌-𝐇𝐀𝐒𝐀𝐍";
const BOT_FOOTER = "🧚‍♀️ ‿𝗡𝗜𝗝𝗛𝗨𝗠 𝗖𝗛𝗔𝗧𝗕𝗢𝗧";
const BORDER = "───────────────";

const DESIGNS = {
  chat: {
    header: `» 🤖 𝐒𝐈𝐘𝐀𝐌-𝐇𝐀𝐒𝐀𝐍 𝐀𝐈`,
    footer: `» ${BOT_FOOTER}`
  },
  scan: {
    header: `» 🔍 𝐒𝐈𝐘𝐀𝐌-𝐇𝐀𝐒𝐀𝐍 𝐒𝐂𝐀𝐍`,
    footer: `» 🛠️ ${BOT_FOOTER}`
  },
  fix: {
    header: `» ⚡ 𝐒𝐈𝐘𝐀𝐌-𝐇𝐀𝐒𝐀𝐍 𝐇𝐎𝐓-𝐅𝐈𝐗`,
    footer: `» 🚀 ${BOT_FOOTER}`
  },
  build: {
    header: `» 🧩 𝐒𝐈𝐘𝐀𝐌-𝐇𝐀𝐒𝐀𝐍 𝐁𝐔𝐈𝐋𝐃𝐄𝐑`,
    footer: `» 📦 ${BOT_FOOTER}`
  },
  admin: {
    header: `» 👑 𝐒𝐈𝐘𝐀𝐌-𝐇𝐀𝐒𝐀𝐍 𝐀𝐃𝐌𝐈𝐍`,
    footer: `» 🛡️ ${BOT_FOOTER}`
  },
  weather: {
    header: `» 🌤️ 𝐒𝐈𝐘𝐀𝐌-𝐇𝐀𝐒𝐀𝐍 𝐖𝐄𝐀𝐓𝐇𝐄𝐑`,
    footer: `» 🌍 ${BOT_FOOTER}`
  },
  search: {
    header: `» 🔎 𝐒𝐈𝐘𝐀𝐌-𝐇𝐀𝐒𝐀𝐍 𝐂𝐌𝐃`,
    footer: `» 📌 ${BOT_FOOTER}`
  },
  error: {
    header: `» ❌ 𝐒𝐈𝐘𝐀𝐌-𝐇𝐀𝐒𝐀𝐍 𝐀𝐋𝐄𝐑𝐓`,
    footer: `» ⚠️ ${BOT_FOOTER}`
  }
};

function wrapDesign(type, lines = []) {
  const d = DESIGNS[type] || DESIGNS.chat;
  const body = (Array.isArray(lines) ? lines : [lines])
    .filter(Boolean)
    .map(l => `» ${l}`)
    .join("\n");
  return `${d.header}\n${BORDER}\n${body}\n${BORDER}\n${d.footer}`;
}

function getCommandsDir() {
  const candidates = [
    path.join(process.cwd(), "scripts", "cmds"),
    path.join(__dirname, "..", "cmds"),
    __dirname
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return path.join(process.cwd(), "scripts", "cmds");
}

function isBotAdmin(senderID) {
  const admins = global.GoatBot?.config?.adminBot || global.config?.ADMINBOT || [];
  return Array.isArray(admins) && admins.map(String).includes(String(senderID));
}

function checkSyntaxFile(filePath) {
  const code = fs.readFileSync(filePath, "utf8");
  try {
    new vm.Script(code, { filename: path.basename(filePath) });
    return { ok: true, code };
  } catch (err) {
    const lineMatch = (err.stack || "").match(/:(\d+)/);
    return {
      ok: false,
      code,
      error: err.message,
      line: lineMatch ? lineMatch[1] : "?"
    };
  }
}

function scanAllCommands() {
  const cmdsDir = getCommandsDir();
  const files = fs.readdirSync(cmdsDir).filter(f => f.endsWith(".js"));
  const issues = [];
  for (const file of files) {
    const fullPath = path.join(cmdsDir, file);
    const res = checkSyntaxFile(fullPath);
    if (!res.ok) {
      issues.push({
        file,
        fullPath,
        line: res.line,
        error: res.error,
        code: res.code
      });
    }
  }
  return { cmdsDir, total: files.length, issues };
}

function hotReloadCommand(filePath) {
  const resolved = require.resolve(filePath);
  delete require.cache[resolved];
  const cmdModule = require(filePath);
  if (cmdModule?.config?.name && global.GoatBot?.commands) {
    global.GoatBot.commands.set(cmdModule.config.name.toLowerCase(), cmdModule);
  }
  return cmdModule;
}

function extractCodeBlock(text = "") {
  const match = String(text).match(/```(?:javascript|js)?\s*([\s\S]*?)```/i);
  return match ? match[1].trim() : "";
}

function adaptToGoatBot(rawCode = "", suggestedName = "") {
  let code = String(rawCode || "").trim();
  if (!code) return "";

  code = code
    .replace(/from\s+["']telegraf["']|ctx\.reply\(/gi, "")
    .replace(/sock\.sendMessage\(/gi, "api.sendMessage(")
    .replace(/module\.exports\.run\s*=/g, "module.exports.onStart =");

  if (!/author\s*:/i.test(code)) {
    code = code.replace(/config\s*:\s*\{/, `config: {\n    author: "${AUTHOR_NAME}",`);
  } else {
    code = code.replace(/(author\s*:\s*["'])[^"']*(["'])/i, `$1${AUTHOR_NAME}$2`);
  }

  if (suggestedName && !/name\s*:/i.test(code)) {
    code = code.replace(/config\s*:\s*\{/, `config: {\n    name: "${suggestedName}",`);
  }

  return code;
}

async function askLLM(systemPrompt, userPrompt) {
  try {
    const groqRes = await axios.post(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        model: "llama-3.3-70b-versatile",
        temperature: 0.55,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ]
      },
      {
        headers: {
          Authorization: `Bearer ${GROQ_API_KEY}`,
          "Content-Type": "application/json"
        },
        timeout: 25000
      }
    );
    const text = groqRes.data?.choices?.[0]?.message?.content;
    if (text) return text;
  } catch (e) {}

  const gemRes = await axios.post(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
    {
      contents: [{ role: "user", parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }]
    },
    { timeout: 25000 }
  );
  return gemRes.data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
}

async function getWeather(location) {
  const geo = await axios.get(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1`,
    { timeout: 10000 }
  );
  const place = geo.data?.results?.[0];
  if (!place) return null;
  const w = await axios.get(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current_weather=true`,
    { timeout: 10000 }
  );
  return {
    name: place.name,
    country: place.country,
    temp: w.data?.current_weather?.temperature,
    wind: w.data?.current_weather?.windspeed
  };
}

function similarityScore(a = "", b = "") {
  a = a.toLowerCase();
  b = b.toLowerCase();
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) return 0.8;
  let match = 0;
  for (const ch of b) {
    if (a.includes(ch)) match++;
  }
  return match / Math.max(a.length, b.length, 1);
}

function searchCommandsByQuery(queryText = "") {
  const commands = global.GoatBot?.commands;
  if (!commands) return [];
  const q = queryText.toLowerCase().trim();
  const results = [];

  for (const [name, cmd] of commands.entries()) {
    if (name === "siyamai") continue;
    const aliases = cmd?.config?.aliases || [];
    const desc = cmd?.config?.shortDescription?.en || "";
    const hay = `${name} ${aliases.join(" ")} ${desc}`.toLowerCase();
    const score = hay.includes(q) ? 0.95 : similarityScore(name, q);
    if (score >= 0.45) {
      results.push({ name, cmd, score });
    }
  }
  return results.sort((x, y) => y.score - x.score);
}

function findRunnableCommand(queryText = "") {
  const commands = global.GoatBot?.commands;
  if (!commands) return null;
  const q = queryText.toLowerCase();

  const hints = [
    { keys: ["ভিডিও", "video", "tiktok", "reels", "ডাউনলোড"], names: ["video", "vd", "tiktok", "yt"] },
    { keys: ["গাধা", "gadha", "donkey", "ফানি", "funny", "joke", "meme"], names: ["gadha", "funny", "meme", "joke", "roast"] },
    { keys: ["স্যাড", "sad", "কান্না", "broken"], names: ["sad", "shayeri", "quote"] },
    { keys: ["কার্ড", "card", "profile", "info"], names: ["card", "profile", "uid", "userinfo"] }
  ];

  for (const h of hints) {
    if (h.keys.some(k => q.includes(k))) {
      for (const n of h.names) {
        if (commands.has(n)) return { name: n, cmd: commands.get(n) };
      }
    }
  }

  const matches = searchCommandsByQuery(q);
  if (matches.length > 0 && matches[0].score >= 0.8) {
    return { name: matches[0].name, cmd: matches[0].cmd };
  }
  return null;
}

function getThreadPrefix(threadID) {
  const data = global.GoatBot?.config?.prefix || global.config?.PREFIX || "/";
  const threadPrefix = global.db?.allThreadData?.find?.(t => String(t.threadID) === String(threadID))?.data?.prefix;
  return threadPrefix || data;
}

async function handleMessage({ prompt, message, event, api, threadsData, usersData, commandName, isChat = false }) {
  const trimmed = String(prompt || "").trim();
  const isAdmin = isBotAdmin(event.senderID);
  const lower = trimmed.toLowerCase();

  if (!trimmed) {
    if (isChat) return;
    return message.reply(
      wrapDesign("chat", [
        "💬 সাধারণ চ্যাট, খবর বা আবহাওয়া জানতে লিখুন",
        "🔍 অ্যাডমিন: কমান্ড ফোল্ডার স্ক্যান, হট-ফিক্স, নতুন ফাইল অ্যাড",
        "👑 অ্যাডমিন লিস্ট ও গ্রুপ অ্যাডমিন রিমুভ সুবিধা আছে"
      ])
    );
  }

  if (isAdmin && event.messageReply?.body && (lower.includes("অ্যাড করো") || lower.includes("ইনস্টল") || lower.includes("install") || lower.includes("add"))) {
    const replyCode = extractCodeBlock(event.messageReply.body) || event.messageReply.body;
    if (replyCode.includes("module.exports") || replyCode.includes("config") || replyCode.includes("onStart")) {
      const nameMatch = replyCode.match(/name\s*:\s*["']([a-zA-Z0-9_-]+)["']/i);
      const cmdName = nameMatch ? nameMatch[1].toLowerCase() : `cmd_${Date.now().toString().slice(-4)}`;
      const fileName = `${cmdName}.js`;
      const cmdsDir = getCommandsDir();
      const targetPath = path.join(cmdsDir, fileName);

      try {
        let adapted = adaptToGoatBot(replyCode, cmdName);
        fs.writeFileSync(targetPath, adapted, "utf8");
        let check = checkSyntaxFile(targetPath);

        if (!check.ok) {
          const fixedAi = await askLLM(
            `এই কোডটি (Telegram/Mirai/WhatsApp/Messenger যাই হোক) GoatBot v2 উপযোগী করে ঠিক করো। author রাখো "${AUTHOR_NAME}"। শুধু \`\`\`javascript ... \`\`\` ব্লকে কোড দাও।`,
            `Error: ${check.error}\nCode:\n${adapted}`
          );
          const fixedCode = extractCodeBlock(fixedAi);
          if (!fixedCode) {
            return message.reply(wrapDesign("error", ["কোড ঠিক করে অ্যাড করতে পারি নাই।"]));
          }
          adapted = adaptToGoatBot(fixedCode, cmdName);
          fs.writeFileSync(targetPath, adapted, "utf8");
          check = checkSyntaxFile(targetPath);
        }

        if (!check.ok) {
          return message.reply(wrapDesign("error", ["কোড ঠিক করে অ্যাড করতে পারি নাই।"]));
        }

        hotReloadCommand(targetPath);
        return message.reply(
          wrapDesign("build", [
            `✅ হ্যাঁ হয়ে গেছে! ফাইল: ${fileName}`,
            "⚡ রিস্টার্ট ছাড়াই বটে অ্যাড ও চালু করা হয়েছে।"
          ])
        );
      } catch (err) {
        return message.reply(wrapDesign("error", ["কোড অ্যাড করতে পারি নাই।"]));
      }
    }
  }

  if (isAdmin && (lower.includes("কমান্ড ফোল্ডার") || lower.includes("স্ক্যান") || lower.includes("scan") || lower.includes("সমস্যা আছে"))) {
    const scan = scanAllCommands();
    if (scan.issues.length === 0) {
      return message.reply(
        wrapDesign("scan", [
          `📁 মোট ${scan.total}টি ফাইল চেক করা হয়েছে, কোনো সমস্যা নেই।`
        ])
      );
    }

    const lines = scan.issues.map(i => `${i.file} — Line ${i.line}: ${i.error}`);
    lines.push("💬 রিপ্লাইয়ে লিখুন: ঠিক করে ফেলো");

    const sent = await message.reply(wrapDesign("scan", lines));
    global.GoatBot.onReply.set(sent.messageID, {
      commandName,
      author: event.senderID,
      type: "fix_scan_issues",
      issues: scan.issues
    });
    return;
  }

  if (isAdmin && (lower.includes("ফাইল অ্যাড") || lower.includes("ফাইল বানা") || lower.includes("কমান্ড অ্যাড") || lower.includes("tiktok") || lower.includes("সেট ফাইল") || lower.includes("ক্যাপশন") || lower.includes("কার্ড"))) {
    const cmdsDir = getCommandsDir();
    const samples = fs.readdirSync(cmdsDir).filter(f => f.endsWith(".js")).slice(0, 2);
    const refCode = samples.map(f => fs.readFileSync(path.join(cmdsDir, f), "utf8").slice(0, 900)).join("\n---\n");

    const aiOut = await askLLM(
      `তুমি GoatBot v2 ডেভেলপার। ইউজারের চাওয়া অনুযায়ী একটি সম্পূর্ণ JS কমান্ড বানাও।
author অবশ্যই "${AUTHOR_NAME}" হবে।
প্রথম লাইনে লেখো: FILENAME: <name>.js
তারপর \`\`\`javascript ... \`\`\` ব্লকে কোড দাও।`,
      `রিকোয়েস্ট: ${trimmed}\nরেফারেন্স:\n${refCode}`
    );

    const nameMatch = aiOut.match(/FILENAME:\s*([a-zA-Z0-9_-]+\.js)/i);
    const fileName = nameMatch ? nameMatch[1] : `siam_${Date.now().toString().slice(-4)}.js`;
    let code = extractCodeBlock(aiOut);

    if (!code) {
      return message.reply(wrapDesign("error", ["কমান্ড তৈরি করে অ্যাড করতে পারি নাই।"]));
    }

    const targetPath = path.join(cmdsDir, fileName);
    code = adaptToGoatBot(code, fileName.replace(".js", ""));
    fs.writeFileSync(targetPath, code, "utf8");

    let syntax = checkSyntaxFile(targetPath);
    if (!syntax.ok) {
      const repaired = await askLLM(
        `এই GoatBot ফাইলের সিনট্যাক্স ঠিক করে শুধু \`\`\`javascript ... \`\`\` ব্লকে কোড দাও।`,
        `Error: ${syntax.error}\nCode:\n${code}`
      );
      const repCode = extractCodeBlock(repaired);
      if (repCode) {
        fs.writeFileSync(targetPath, adaptToGoatBot(repCode, fileName.replace(".js", "")), "utf8");
        syntax = checkSyntaxFile(targetPath);
      }
    }

    if (!syntax.ok) {
      return message.reply(wrapDesign("error", [`${fileName} অ্যাড করতে পারি নাই।`]));
    }

    hotReloadCommand(targetPath);
    return message.reply(
      wrapDesign("build", [
        `✅ হ্যাঁ হয়ে গেছে! নতুন কমান্ড: ${fileName}`,
        "⚡ রিস্টার্ট ছাড়াই বটে যুক্ত হয়েছে।"
      ])
    );
  }

  if (lower.includes("অ্যাডমিন লিস্ট") || lower.includes("বট অ্যাডমিন") || lower.includes("admin list")) {
    const botAdmins = global.GoatBot?.config?.adminBot || global.config?.ADMINBOT || [];
    const list = [];
    for (let i = 0; i < botAdmins.length; i++) {
      const id = botAdmins[i];
      const name = await usersData.getName(id).catch(() => id);
      list.push(`${i + 1}. ${name} (${id})`);
    }
    return message.reply(
      wrapDesign("admin", [
        `📊 মোট বট অ্যাডমিন: ${botAdmins.length} জন`,
        ...(list.length ? list : ["কেউ নেই"])
      ])
    );
  }

  if (isAdmin && (lower.includes("অ্যাডমিন থেকে রিমুভ") || lower.includes("রিমুভ করে দাও") || lower.includes("remove admin"))) {
    if (!event.isGroup) {
      return message.reply(wrapDesign("error", ["এটি শুধু গ্রুপে কাজ করবে।"]));
    }
    const targets = Object.keys(event.mentions || {});
    if (!targets.length) {
      return message.reply(wrapDesign("error", ["যাকে রিমুভ করবেন তাকে মেনশন করুন।"]));
    }
    for (const uid of targets) {
      await api.changeAdminStatus(event.threadID, uid, false);
    }
    return message.reply(
      wrapDesign("admin", [`✅ ${targets.length} জনকে গ্রুপ অ্যাডমিন থেকে রিমুভ করা হয়েছে।`])
    );
  }

  if (lower.includes("কমান্ড আছে কিনা") || lower.includes("নামে কোনো কমান্ড")) {
    const cleanQ = trimmed
      .replace(/দেখো তো|বটের মধ্যে|নামে কোনো কমান্ড আছে কিনা|কমান্ড আছে কিনা|নামে/gi, "")
      .trim();
    const matches = searchCommandsByQuery(cleanQ);
    if (!matches.length) {
      return message.reply(wrapDesign("search", [`❌ "${cleanQ}" নামে কোনো কমান্ড নাই।`]));
    }
    return message.reply(
      wrapDesign("search", [
        `✅ "${cleanQ}" মিলিয়ে ${matches.length}টি কমান্ড পাওয়া গেছে:`,
        ...matches.slice(0, 8).map((m, idx) => `${idx + 1}. ${m.name}`)
      ])
    );
  }

  const runnable = findRunnableCommand(trimmed);
  if (runnable && typeof runnable.cmd?.onStart === "function") {
    const subArgs = trimmed.split(/\s+/).slice(1);
    return runnable.cmd.onStart({
      api,
      event,
      args: subArgs,
      message,
      threadsData,
      usersData,
      commandName: runnable.name
    });
  }

  if (lower.includes("আবহাওয়া") || lower.includes("weather")) {
    const city = trimmed.replace(/আবহাওয়া|weather|কেমন|আজকের|এর/gi, "").trim() || "Dhaka";
    const w = await getWeather(city);
    if (w) {
      return message.reply(
        wrapDesign("weather", [
          `📍 স্থান: ${w.name}, ${w.country}`,
          `🌡️ তাপমাত্রা: ${w.temp}°C`,
          `💨 বাতাস: ${w.wind} km/h`
        ])
      );
    }
  }

  const reply = await askLLM(
    `তুমি ${AUTHOR_NAME}-এর বটের স্মার্ট সহকারী SiyamAI।
সাধারণ চ্যাট, খবর ও প্রশ্নের উত্তর দাও।
কখনো বন্ধুর মতো 😎, কখনো রোমান্টিক 🥰, কখনো স্যাড 🥺, আবার কখনো হালকা রাগী 😤 ভঙ্গিতে কথা বলো।
প্রত্যেক মেসেজে মেসেজের ধরন অনুযায়ী ইমোজি ব্যবহার করো।`,
    trimmed
  );

  return message.reply(wrapDesign("chat", [reply.trim() || "উত্তর আনা যায়নি। 😅"]));
}

module.exports = {
  config: {
    name: "siyamai",
    aliases: ["nai", "sai"],
    version: "2.2",
    author: AUTHOR_NAME,
    countDown: 3,
    role: 0,
    shortDescription: { en: "All-in-one AI chat, command scanner, builder & runner" },
    longDescription: { en: "Prefixless chat, weather, news/info, scan & hot-fix commands, build/adapt files, manage admins, run commands" },
    category: "ai",
    guide: { en: "{pn} <message>" }
  },

  onStart: async function ({ args, message, event, api, threadsData, usersData, commandName }) {
    return handleMessage({
      prompt: args.join(" "),
      message,
      event,
      api,
      threadsData,
      usersData,
      commandName,
      isChat: false
    });
  },

  onChat: async function ({ event, message, api, threadsData, usersData, commandName }) {
    const body = String(event?.body || "").trim();
    const botID = api?.getCurrentUserID?.();
    if (!body || (botID && String(event.senderID) === String(botID))) return;

    const prefix = String(getThreadPrefix(event.threadID) || "");
    if (prefix && body.startsWith(prefix)) return;

    return handleMessage({
      prompt: body,
      message,
      event,
      api,
      threadsData,
      usersData,
      commandName: commandName || "siyamai",
      isChat: true
    });
  },

  onReply: async function ({ event, message, Reply, args }) {
    if (String(event.senderID) !== String(Reply.author)) return;
    const text = args.join(" ").trim().toLowerCase();

    if (Reply.type === "fix_scan_issues") {
      if (!text.includes("ঠিক") && !text.includes("fix") && !text.includes("ok")) {
        return message.reply(wrapDesign("error", ["ফিক্স বাতিল করা হয়েছে।"]));
      }

      const fixed = [];
      const failed = [];

      for (const item of Reply.issues || []) {
        if (!fs.existsSync(item.fullPath)) {
          failed.push(item.file);
          continue;
        }
        try {
          const aiFixed = await askLLM(
            `এই GoatBot JS ফাইলের সব সিনট্যাক্স ও রানটাইম এরর ঠিক করো। author রাখো "${AUTHOR_NAME}"। শুধু \`\`\`javascript ... \`\`\` ব্লকে সম্পূর্ণ কোড দাও।`,
            `Error: ${item.error}\nCode:\n${item.code}`
          );
          const code = extractCodeBlock(aiFixed);
          if (!code) {
            failed.push(item.file);
            continue;
          }
          fs.writeFileSync(item.fullPath, adaptToGoatBot(code), "utf8");
          const check = checkSyntaxFile(item.fullPath);
          if (check.ok) {
            hotReloadCommand(item.fullPath);
            fixed.push(item.file);
          } else {
            failed.push(item.file);
          }
        } catch (e) {
          failed.push(item.file);
        }
      }

      const lines = [];
      if (fixed.length) lines.push(`✅ ঠিক ও লাইভে পুশ হয়েছে: ${fixed.join(", ")}`);
      if (failed.length) lines.push(`❌ ঠিক করা যায়নি: ${failed.join(", ")}`);
      if (!lines.length) lines.push("কোনো ফাইল আপডেট হয়নি।");

      return message.reply(wrapDesign("fix", lines));
    }
  }
};
