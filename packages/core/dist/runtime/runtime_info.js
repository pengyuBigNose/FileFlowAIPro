"运行时信息";
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRuntimeInfo = getRuntimeInfo;
const protocol_1 = require("@fileflow/protocol");
const CORE_VERSION = '0.1.0';
function getRuntimeInfo() {
    return protocol_1.RuntimeInfoSchema.parse({
        name: 'FileFlow Core',
        version: CORE_VERSION,
        protocolVersion: protocol_1.PROTOCOL_VERSION
    });
}
//# sourceMappingURL=runtime_info.js.map