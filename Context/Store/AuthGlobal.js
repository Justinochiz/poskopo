import React from "react";

export default React.createContext({
  user: null,
  role: null,
  loading: true,
  error: '',
  signIn: async () => {},
  signOut: async () => {},
});