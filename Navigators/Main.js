import React, { useEffect } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch } from 'react-redux';

import POSRegister from '../Screens/POS/POSRegister';
import CartNavigator from './CartNavigator';
import AdminNavigator from './AdminNavigator';
import CartIcon from '../Shared/CartIcon';
import { bootstrapPOS } from '../Redux/Actions/posActions';

const Tab = createBottomTabNavigator();

const Main = () => {
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch(bootstrapPOS());
  }, [dispatch]);

  return (
    <Tab.Navigator
      initialRouteName="Admin"
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarShowLabel: true,
        tabBarActiveTintColor: '#0F766E',
        tabBarInactiveTintColor: '#64748B',
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
      }}
    >
      <Tab.Screen
        name="Admin"
        component={AdminNavigator}
        options={{
          tabBarLabel: 'Admin',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="speedometer-outline" color={color} size={size ?? 24} />
          ),
        }}
      />

      <Tab.Screen
        name="POS"
        component={POSRegister}
        options={{
          tabBarLabel: 'POS',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="barcode-outline" color={color} size={size ?? 24} />
          ),
        }}
      />

      <Tab.Screen
        name="Cashier"
        component={CartNavigator}
        options={{
          tabBarLabel: 'Cashier',
          tabBarIcon: ({ color, size }) => (
            <>
              <Ionicons name="cash-outline" color={color} size={size ?? 24} />
              <CartIcon />
            </>
          ),
        }}
      />
    </Tab.Navigator>
  );
};

export default Main;
