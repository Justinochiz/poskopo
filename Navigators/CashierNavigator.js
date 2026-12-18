import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';

import CartIcon from '../Shared/CartIcon';
import CartNavigator from './CartNavigator';
import POSRegister from '../Screens/POS/POSRegister';
import StoreLedgersView from '../Screens/Admin/StoreLedgersView';

const Tab = createBottomTabNavigator();

const CashierNavigator = () => {
  return (
    <Tab.Navigator
      initialRouteName="POS"
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: '#0F766E',
        tabBarInactiveTintColor: '#64748B',
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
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
      <Tab.Screen
        name="Store Ledger"
        component={StoreLedgersView}
        options={{
          tabBarLabel: 'Ledger',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="book-outline" color={color} size={size ?? 24} />
          ),
        }}
      />
    </Tab.Navigator>
  );
};

export default CashierNavigator;
