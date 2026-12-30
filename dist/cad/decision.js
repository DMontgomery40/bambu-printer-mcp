export async function designDecision(request, server) {
    const question = request.question.trim();
    const choices = request.options.map(label => label.trim());
    if (new Set(choices.map(label => label.toLowerCase())).size !== choices.length)
        throw new Error("Each choice must describe a different result.");
    const form = {
        mode: "form", message: question,
        requestedSchema: {
            type: "object",
            properties: {
                choice: { type: "string", title: "Choose one", enum: choices },
                text: { type: "string", title: "Or write your own answer", maxLength: 2000,
                    description: "Your written answer takes precedence over a selection." },
            },
        },
    };
    const modes = server?.getClientCapabilities()?.elicitation;
    const canAsk = modes && ("form" in modes || Object.keys(modes).length === 0);
    const deferred = {
        status: "needs_input", ask: { question, options: choices },
        elicitation: { method: "elicitation/create", params: form },
        next: "Return needs_closeup and copy ask unchanged. Wait for an answer. Do not choose on the person's behalf.",
    };
    if (request.delivery === "project" || !server || !canAsk)
        return deferred;
    // Respect cancellation and decline. A transport error must not invent a preference.
    const answer = await server.elicitInput(form);
    if (answer.action !== "accept")
        return { status: answer.action, next: "No preference was given." };
    const text = typeof answer.content?.text === "string" ? answer.content.text.trim() : "";
    const selected = choices.find(label => label === answer.content?.choice);
    if (text.length > 2000)
        throw new Error("Answer is too long.");
    if (!text && !selected)
        return deferred;
    return { status: "answered", question, answer: text || selected, source: text ? "written" : "selection" };
}
