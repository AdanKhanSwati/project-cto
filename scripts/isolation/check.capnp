using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [
    # No listeners. Replace the default network service for all isolates.
    (name = "internet", worker = (
      compatibilityDate = "2026-12-16",
      modules = [(name = "deny.mjs", esModule = "export default {fetch(){return new Response(null,{status:403})}}")]
    )),
    (name = "runner", worker = (
      compatibilityDate = "2026-12-16", globalOutbound = "internet", limits = (memoryMb = 64),
      modules = [
        (name = "entry.mjs", esModule = embed "entry.mjs"),
        (name = "candidate.mjs", esModule = embed "candidate.mjs")
      ]
    )),
    (name = "output", disk = (path = "out", writable = true)),
    (name = "probe", worker = (
      compatibilityDate = "2026-12-16", limits = (memoryMb = 64),
      modules = [
        (name = "probe.mjs", esModule = embed "probe.mjs")
      ],
      bindings = [(name = "INPUTS", json = embed "inputs.json"), (name = "TARGET", service = "runner"), (name = "OUT", service = "output")]
    ))
  ]
);
