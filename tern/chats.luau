--!strict
-- Turns the files the LitGrok hooks keep (one per pane, .grok/hooks/tern-pane.mjs) into the rows of the list.

local DAY = 24 * 60 * 60
local QUIET = 15 * 60 -- a turn that says nothing for this long may have ended unheard: Grok broke off, or its hook did not run
local HELPER = 2 * 60 * 60 -- a helper whose end was never heard is no longer counted after this
local FULL = 80 -- percent of the context from which on a row warns
local ORDER = { ask = 1, failed = 2, done = 3, work = 4, rest = 5 }

export type Row = { pane: number, name: string, mood: string, line: string?, count: string?, blocked: string?, time: string?, full: string?, since: number, here: boolean }

local chats = {}

local function text(value: any): string?
	return if type(value) == "string" and value ~= "" then value else nil
end

local function number(value: any): number?
	return if type(value) == "number" then value else nil
end

local function age(seconds: number): string
	local minutes = math.max(0, seconds) // 60
	if minutes < 1 then
		return "now"
	elseif minutes < 60 then
		return minutes .. "m"
	elseif minutes < 24 * 60 then
		return string.format("%dh %02dm", minutes // 60, minutes % 60)
	end
	return minutes // (24 * 60) .. "d"
end

--- Whether a file still tells of a chat: this version's, and of the last day.
function chats.fresh(record: any, now: number): boolean
	return type(record) == "table" and record.v == 1 and now - (number(record.at) or 0) < DAY
end

local function helpers(record: any, now: number): number
	local count = 0
	for _, one in if type(record.helpers) == "table" then record.helpers else {} do
		if type(one) == "table" and now - (number(one.since) or 0) < HELPER then
			count += 1
		end
	end
	return count
end

local function doing(record: any, now: number): string?
	local parts = {}
	table.insert(parts, text(record.discipline))
	local stage = text(record.stage)
	if stage and stage ~= "done" then
		table.insert(parts, stage)
	end
	local count = helpers(record, now)
	if count > 0 then
		table.insert(parts, count .. (if count == 1 then " helper" else " helpers"))
	end
	local still = now - (number(record.at) or now)
	if record.state == "working" and still >= QUIET then
		table.insert(parts, "no sign for " .. age(still))
	end
	return if #parts > 0 then table.concat(parts, " · ") else nil
end

--- Whether the shell of a pane has no program running any more. A shell that reports its commands to Tern has one running or
--- a last one. Where it reports none, only the prompt tells; but Grok asks the terminal something at its start that makes
--- Tern see a prompt while Grok runs, so there a title of Grok's keeps the chat.
function chats.left(info: any): boolean
	local own = text(info.title) or ""
	local titled = own == "grok" or string.find(own, " %- grok$") ~= nil
	return info.running == nil and (info.last ~= nil or (info.at_prompt == true and not titled))
end

--- The name of the chat in the title Grok gives the pane: "<name> - grok" at rest and "<turning sign> - <phase> - <name> - grok"
--- at work, both at first without the name. The phase ends at the first " - "; what follows is the name, dashes and all.
--- A program that sets no title shows its command line there, and that is no name for a chat.
local function title(info: any): string?
	local own = string.match(text(info.title) or "", "^%s*(.-)%s*$")
	local line = if type(info.running) == "table" then text(info.running.line) else nil
	local typed = string.match(line or "", "^%s*(.-)%s*$")
	if own == "" or own == "grok" or own == info.program or own == typed or own == string.match(typed or "", "^%S+") then
		return nil
	end
	local told = string.match(own or "", "^(.+) %- grok$")
	-- The turning sign is one of the braille letters U+2800 to U+28FF.
	if told and string.find(told, "^\226[\160-\163][\128-\191] %- ") then
		return string.match(told, "^.- %- .- %- (.+)$")
	end
	return told or own
end

--- One row. `seen` is the end of a turn the user has already looked at.
function chats.row(info: any, record: any, seen: number?, here: boolean, now: number): Row
	local since = number(record.since) or now
	local mood = "rest"
	if record.state == "waiting" then
		mood = "ask"
	elseif record.state == "working" then
		mood = "work"
	elseif (record.state == "done" or record.state == "failed") and seen ~= since then
		mood = record.state
	end
	local done, total, context = number(record.done), number(record.total), number(record.context)
	local blocked = number(record.blocked) or 0
	return {
		pane = info.pane,
		name = title(info) or text(record.name) or "Grok",
		mood = mood,
		line = if mood == "ask" then text(record.question) or "A question waits in the chat." elseif mood == "failed" then "The last turn broke off." else doing(record, now),
		count = if done and total and total > 0 then done .. "/" .. total else nil,
		blocked = if done and total and total > 0 and blocked > 0 then blocked .. " blocked" else nil,
		time = if mood == "rest" then nil else age(now - since),
		full = if context and context >= FULL then context .. "%" else nil,
		since = since,
		here = here,
	}
end

--- Who needs the user comes first, the longest wait on top; those at work and at rest keep the order of their panes.
function chats.sort(rows: { Row }): { Row }
	table.sort(rows, function(a, b)
		if a.mood ~= b.mood then
			return ORDER[a.mood] < ORDER[b.mood]
		end
		if ORDER[a.mood] < ORDER.work and a.since ~= b.since then
			return a.since < b.since
		end
		return a.pane < b.pane
	end)
	return rows
end

--- The chat to go to next: the first in need after the one in front, round and round. Nil when no other one needs the user.
function chats.next(rows: { Row }): number?
	local need, at = {}, 0
	for _, row in rows do
		if ORDER[row.mood] < ORDER.work then
			table.insert(need, row)
			if row.here then
				at = #need
			end
		end
	end
	local row = need[at % math.max(1, #need) + 1]
	return if row and not row.here then row.pane else nil
end

function chats.summary(rows: { Row }): (string, boolean)
	local asks, works = 0, 0
	for _, row in rows do
		asks += if row.mood == "ask" then 1 else 0
		works += if row.mood == "work" then 1 else 0
	end
	return if asks > 0 then asks .. " for you" elseif works > 0 then works .. " at work" else "", asks > 0
end

return chats
