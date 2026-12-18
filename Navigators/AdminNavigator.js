import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import AdminConsole from '../Screens/Admin/AdminConsole';
import Orders from '../Screens/Admin/Orders';
import Products from '../Screens/Admin/Products';
import ProductForm from '../Screens/Admin/ProductForm';
import Categories from '../Screens/Admin/Categories';

const Stack = createNativeStackNavigator();

const AdminNavigator = () => {
  return (
    <Stack.Navigator initialRouteName="AdminConsole">
      <Stack.Screen
        name="AdminConsole"
        component={AdminConsole}
        options={{
          headerShown: false,
        }}
      />
      <Stack.Screen
        name="Products"
        component={Products}
        options={{
          title: 'Inventory',
        }}
      />
      <Stack.Screen name="Categories" component={Categories} />
      <Stack.Screen
        name="Orders"
        component={Orders}
        options={{ title: 'Sales History' }}
      />
      <Stack.Screen
        name="ProductForm"
        component={ProductForm}
        options={{ title: 'Add / Edit Product' }}
      />
    </Stack.Navigator>
  );
};

export default AdminNavigator;
