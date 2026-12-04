import fs from 'node:fs'
const p = 'src/lib/strings.ts'
let t = fs.readFileSync(p, 'utf8')
const a = "        editTitle: '\u0420\u0435\u0434\u0430\u043a\u0442\u0438\u0440\u043e\u0432\u0430\u0442\u044c \u0442\u043e\u0432\u0430\u0440',\n"
if (t.split(a).length - 1 !== 1) throw new Error('anchor')
t = t.replace(
  a,
  a +
    "        /** The create button says what appears from this form; this one says what ends it. Two\n" +
    "         *  words, and a test that looks for the wrong one is a bug in the test, not in the form. */\n" +
    "        editConfirm: '\u0421\u043e\u0445\u0440\u0430\u043d\u0438\u0442\u044c',\n",
)
fs.writeFileSync(p, t)
console.log('editConfirm added')
