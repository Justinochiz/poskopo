import { legacy_createStore as createStore, combineReducers, applyMiddleware } from 'redux';
import { thunk } from 'redux-thunk';

import cartItems from './Reducers/cartItems';
import posReducer from './Reducers/posReducer';

const reducers = combineReducers({
  cartItems,
  pos: posReducer,
});

const store = createStore(reducers, applyMiddleware(thunk));

export default store;
