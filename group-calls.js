/* Appwrite rebuild: calling is intentionally disabled until a secure token function is deployed. */
window.UnitaryGroupCalls = {
  async join() {
    throw new Error("Group voice and video calls are not enabled yet. The secure Appwrite calling service must be deployed first.");
  },
  async leave() {
    return true;
  }
};
