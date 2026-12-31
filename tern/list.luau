--!strict
-- Draws the rows chats.luau made. A row is one button: it leads to its chat.

local SIGN = { ask = "?", failed = "!", done = "✓", work = "", rest = "" }
local WORD = { ask = "waits for you", failed = "broke off", done = "has finished", work = "works", rest = "rests" }

local AGAIN_MS = 60 * 1000 -- until a drawing that failed is tried again
local FORGET_MS = 10 * 60 * 1000 -- until that failure is forgotten

local kit = tern.kit
local view: any = nil
local spot = "" -- the element the view draws in
local spots = 0
local newest: any = nil -- the last model, also of the time in which nothing is drawn
local failed, resting = false, false

--- A view whose drawing broke off draws nothing any more, so every try gets a view and an element of its own.
local function clear(ui: any)
	if spot ~= "" then
		ui.remove(spot)
	end
	spots += 1
	spot = "spot" .. spots
	view = kit.view()
	ui.el(spot, "", "div")
end

local function row(list: any, chat: any)
	local button = kit.el(list, "pane" .. chat.pane, "button", {
		class = "chat " .. chat.mood .. (if chat.here then " here" else ""),
		title = chat.name .. " " .. WORD[chat.mood] .. (if chat.line then ": " .. chat.line else ""),
		on = { click = function(ui)
			ui.send("list", "go", tostring(chat.pane))
		end },
	})
	kit.el(button, "sign", "span", { class = "sign", text = SIGN[chat.mood] })
	local top = if chat.blocked then kit.el(button, "top", "span", { class = "top" }) else button
	kit.el(top, "name", "span", { class = "name", text = chat.name })
	local facts = kit.el(top, "facts", "span", { class = "facts" })
	if chat.full then
		kit.el(facts, "full", "span", { class = "full", text = chat.full, title = "The context is nearly full" })
	end
	if chat.count then
		kit.el(facts, "count", "span", { class = "count", text = chat.count })
	end
	if chat.blocked then
		local blocked = kit.el(facts, "blocked", "span", { class = "blocked" })
		kit.el(blocked, "words", "span", { class = "words", text = "· " .. chat.blocked })
	end
	if chat.time then
		kit.el(facts, "time", "span", { text = chat.time })
	end
	if chat.line then
		kit.el(button, "line", "span", { class = "line", text = chat.line })
	end
end

local function draw(ui: any, model: any)
	view.render(ui, spot, nil, function(root)
		local face = if model.face then model.face .. ", var(--mono)" else nil
		local head = kit.el(root, "head", "button", {
			class = "head",
			["--face"] = face,
			["aria-expanded"] = if model.folded then "false" else "true",
			on = { click = function(ui)
				ui.send("head", "fold", "")
			end },
		})
		kit.el(head, "lit", "span", { class = "lit", text = "LIT" })
		kit.el(head, "grok", "span", { class = "grok", text = "grok" })
		kit.el(head, "sum", "span", { class = if model.asks then "sum asks" else "sum", text = model.sum })
		kit.el(head, "arrow", "span", { class = if model.folded then "arrow" else "arrow open", icon = "chev-r" })
		if not model.folded then
			local list = kit.el(root, "list", "div", { class = "list", ["--face"] = face })
			for _, chat in model.rows do
				row(list, chat)
			end
		end
	end)
end

--- Draws the model. After a failure the list is away for a while and then comes back; a second failure soon after goes to
--- Tern, which shows it.
local function show(ui: any, model: any)
	newest = model
	if resting then
		return
	end
	local ok, why = pcall(draw, ui, model)
	if ok then
		return
	elseif failed then
		error(why, 0)
	end
	failed, resting = true, true
	clear(ui)
	ui.after(AGAIN_MS, function(later)
		resting = false
		show(later, newest)
	end)
	ui.after(FORGET_MS, function()
		failed = false
	end)
end

return {
	mount = function(ui, model)
		clear(ui)
		show(ui, model)
	end,
	update = show,
	event = function(ui, ev)
		view.event(ui, ev)
	end,
}
