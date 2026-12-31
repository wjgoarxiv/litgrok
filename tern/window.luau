--!strict
-- The list of Grok chats in Tern's sidebar. A chat typed in a shell is no agent to Tern, so a pane counts as one while the
-- LitGrok hooks keep a file for it. The files are looked at once a second; without any there is no list and no work.

local chats = require("./chats")

-- The home folder as the hooks find it (ternFolder in .grok/hooks/tern-pane.mjs), where an empty variable is none.
local function home(): string
	for _, name in { "HOME", "USERPROFILE" } do
		local path = tern.getenv(name)
		if path and path ~= "" then
			return path
		end
	end
	return ""
end

local FOLDER = home() .. "/.grok/litgrok-tern"
local LOOK_MS = 1000
local AGAIN_MS = 60 * 1000
local CLEAN_SECONDS = 60
local FORGET_SECONDS = 10 * 60
local MOST_BYTES = 4096

local rows: { chats.Row } = {}
local shown = "" -- the model on the screen; "" when nothing is mounted
local stopped = false -- put away by the user, or broken twice
local broke, cleaned = 0, 0 -- when the list broke last, and when old files were looked for
local memory: { [string]: any } = {} -- what Tern's store did not take; it lasts until a reload

local function recall(key: string): any
	if memory[key] ~= nil then
		return memory[key]
	end
	local ok, value = pcall(tern.kv.get, key)
	return if ok then value else nil
end

local function keep(key: string, value: any)
	memory[key] = if pcall(tern.kv.set, key, value) then nil else value
end

--- The ends of turns the user has seen, by pane.
local function ends(): { [string]: number }
	local kept = recall("seen")
	return if type(kept) == "table" then kept else {}
end

local function forget(pane: number)
	pcall(tern.fs.remove, FOLDER .. "/" .. pane .. ".json")
end

--- The file of a pane, or nil; the bound also refuses a link.
local function read(pane: number): any
	local ok, record = pcall(function()
		return tern.json.decode(tern.fs.read(FOLDER .. "/" .. pane .. ".json", MOST_BYTES))
	end)
	return if ok and type(record) == "table" then record else nil
end

local function collect(cx: any): { chats.Row }
	local ok, names = pcall(tern.fs.list, FOLDER)
	local known = {}
	for _, name in if ok then names else {} do
		local pane = tonumber(string.match(name, "^(%d+)%.json$"))
		if pane then
			known[pane] = true
		end
	end
	local now, focused = os.time(), cx.session:focused()
	local front = if focused then cx.session:tab_of(focused) else nil
	local seen, changed, found, open = ends(), false, {}, {}
	for _, info in if next(known) then cx.session:panes() else {} do
		local record = if known[info.pane] then read(info.pane) else nil
		open[info.pane] = true
		if not chats.fresh(record, now) then
			continue
		elseif info.exited or (info.at_prompt and info.kind ~= "agent") then
			-- Back at the shell's prompt the chat is gone, whatever its last word was. Its file goes too, or a chat that was
			-- killed would come back with the next program of the pane.
			forget(info.pane)
		else
			local key = tostring(info.pane)
			if (record.state == "done" or record.state == "failed") and front and cx.session:tab_of(info.pane) == front and seen[key] ~= record.since then
				seen[key], changed = record.since, true
			end
			table.insert(found, chats.row(info, record, seen[key], info.pane == focused, now))
		end
	end
	-- A file of no pane here can belong to another window, so only an old one goes.
	if now - cleaned >= CLEAN_SECONDS then
		cleaned = now
		for pane in known do
			local record = if open[pane] then nil else read(pane)
			if record and record.v == 1 and not chats.fresh(record, now) then
				forget(pane)
			end
		end
	end
	if changed then
		keep("seen", seen)
	end
	return chats.sort(found)
end

-- The user's terminal font: one name or several, quoted for the style sheet; nil for Tern's own.
local function face(cx: any): string?
	local ok, value = pcall(function()
		return cx.settings:get("font_family")
	end)
	local names = {}
	for _, one in if not ok then {} elseif type(value) == "table" then value else { value } do
		for name in string.gmatch(if type(one) == "string" then one else "", "[^,]+") do
			local plain = string.match(string.gsub(name, "[\"'\\;{}<>%c]", ""), "^%s*(.-)%s*$")
			if plain and plain ~= "" then
				table.insert(names, '"' .. plain .. '"')
			end
		end
	end
	return if #names > 0 then table.concat(names, ", ") else nil
end

local function draw(cx: any)
	rows = collect(cx)
	if #rows == 0 or stopped then
		if shown ~= "" then
			tern.ui.unmount("chats")
			shown = ""
		end
		return
	end
	local sum, asks = chats.summary(rows)
	local model = { rows = rows, sum = sum, asks = asks, folded = recall("folded") == true, face = face(cx) }
	local now = tern.json.encode(model)
	if now == shown then
		return
	end
	local fresh = shown == ""
	shown = now
	if not fresh then
		tern.ui.update("chats", model)
		return
	end
	tern.ui.mount("chats", {
		ui = "chats",
		slot = "sidebar.panel",
		model = model,
		event = function(ev, later)
			if ev.ev == "go" then
				local pane = tonumber(ev.value)
				if pane and later.session:pane(pane) then
					later.layout:focus(pane)
				end
			elseif ev.ev == "fold" then
				keep("folded", recall("folded") ~= true)
			end
			pcall(draw, later)
		end,
		closed = function(reason)
			shown, stopped = "", true
			-- list.luau tries a failed drawing again itself; this is for a list that Tern took away.
			if reason ~= "dismissed" and os.time() - broke > FORGET_SECONDS then
				broke = os.time()
				tern.timer(AGAIN_MS, function()
					stopped = false
				end)
			end
		end,
	})
end

tern.command({
	id = "next",
	title = "Next Grok chat that needs me",
	icon = "sparkle",
	run = function(cx)
		rows = collect(cx)
		local pane = chats.next(rows)
		if pane then
			cx.layout:focus(pane)
		else
			cx:toast("info", "No Grok chat needs you")
		end
	end,
})

tern.on("pane_closed", function(ev)
	if read(ev.pane) then
		forget(ev.pane)
	end
	local seen = ends()
	if seen[tostring(ev.pane)] then
		seen[tostring(ev.pane)] = nil
		keep("seen", seen)
	end
end)

local function tick(cx: any)
	pcall(draw, cx)
	tern.timer(LOOK_MS, tick)
end
tern.on("focus", function(_, cx)
	pcall(draw, cx)
end)
tern.timer(0, tick)
