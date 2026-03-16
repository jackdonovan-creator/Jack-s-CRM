import { createContext, useContext, useState, useEffect } from 'react';

const UserContext = createContext(null);

export function UserProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/users')
      .then(r => r.json())
      .then(data => {
        setUsers(data);
        const savedId = localStorage.getItem('crm_user_id');
        const found = data.find(u => u.id === Number(savedId))
          || data.find(u => u.role === 'rep')
          || data[0];
        setCurrentUser(found || null);
      })
      .finally(() => setLoading(false));
  }, []);

  const switchUser = (user) => {
    setCurrentUser(user);
    localStorage.setItem('crm_user_id', String(user.id));
  };

  return (
    <UserContext.Provider value={{ currentUser, users, switchUser, loading }}>
      {children}
    </UserContext.Provider>
  );
}

export const useUser = () => useContext(UserContext);
