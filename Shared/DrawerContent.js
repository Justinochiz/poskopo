import React from 'react';
import { useNavigation } from '@react-navigation/native';
import { Drawer } from 'react-native-paper';

const DrawerContent = () => {
  const navigation = useNavigation();

  return (
    <Drawer.Section title="JAYs POS">
      <Drawer.Item
        label="POS Register"
        icon="barcode-scan"
        onPress={() => navigation.navigate('My app', { screen: 'POS' })}
      />
      <Drawer.Item
        label="Inventory"
        icon="package-variant"
        onPress={() => navigation.navigate('My app', { screen: 'Admin' })}
      />
      <Drawer.Item
        label="Sales History"
        icon="receipt"
        onPress={() => navigation.navigate('My app', { screen: 'Sales' })}
      />
      <Drawer.Item
        label="Catalog"
        icon="view-grid"
        onPress={() => navigation.navigate('My app', { screen: 'Home' })}
      />
      <Drawer.Item
        label="Cashier Account"
        icon="account"
        onPress={() =>
          navigation.navigate('My app', {
            screen: 'Admin',
            params: { screen: 'User' },
          })
        }
      />
    </Drawer.Section>
  );
};

export default DrawerContent;
