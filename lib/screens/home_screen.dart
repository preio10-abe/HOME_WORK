import 'package:flutter/material.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('ゲーム選択'),),
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            ElevatedButton(
              onPressed: () => Navigator.pushNamed(context, '/maze'), 
              child: Text('迷路ゲーム'),
            ),
            ElevatedButton(
              onPressed: () => Navigator.pushNamed(context, '/other'), 
              child: Text('別のゲーム'),
            ),
          ],
        ),
      ),
    );
  }
}